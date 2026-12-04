import http from 'http';
import https from 'https';
import { URL } from 'url';

const RAG_SERVICE_URL = process.env.RAG_SERVICE_URL || 'http://127.0.0.1:8001';

export interface RetrievedChunk {
  text: string;
  section: string;
  similarity: number;
}

export interface SemanticSkillAnalysis {
  skill: string;
  matchedWith: string | null;
  similarity: number;
}

export interface AlignedChunkPair {
  jdSnippet: string;
  resumeSnippet: string;
  section: string;
  similarity: number;
}

export interface SemanticMatchOutput {
  semanticScore: number;
  skillAnalyses: SemanticSkillAnalysis[];
  alignedChunks: AlignedChunkPair[];
  engine: 'chromadb-sentence-transformers' | 'tfidf-fallback';
}

export interface RetrieveContextOutput {
  chunks: RetrievedChunk[];
  jdChunks: { text: string; similarity: number }[];
  engine: 'chromadb-sentence-transformers' | 'tfidf-fallback';
}

function requestJson<T>(method: string, endpoint: string, payload?: unknown, timeoutMs = 15000): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const target = new URL(endpoint, RAG_SERVICE_URL);
      const isHttps = target.protocol === 'https:';
      const bodyStr = payload ? JSON.stringify(payload) : undefined;

      const ragApiKey = process.env.RAG_API_KEY?.trim();
      const headers: Record<string, string> = {};
      if (bodyStr) {
        headers['Content-Type'] = 'application/json';
        headers['Content-Length'] = String(Buffer.byteLength(bodyStr));
      }
      if (ragApiKey) {
        headers['x-rag-api-key'] = ragApiKey;
      }

      const options: http.RequestOptions = {
        hostname: target.hostname,
        port: target.port || (isHttps ? 443 : 80),
        path: target.pathname + target.search,
        method,
        timeout: timeoutMs,
        headers
      };

      const transport = isHttps ? https : http;
      const req = transport.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(JSON.parse(data) as T);
            } catch {
              resolve(null);
            }
          } else {
            resolve(null);
          }
        });
      });

      req.on('error', () => resolve(null));
      req.on('timeout', () => {
        req.destroy();
        resolve(null);
      });

      if (bodyStr) req.write(bodyStr);
      req.end();
    } catch {
      resolve(null);
    }
  });
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

function fallbackCosineSimilarity(a: string, b: string): number {
  const tokensA = tokenize(a);
  const tokensB = tokenize(b);
  if (!tokensA.length || !tokensB.length) return 0;

  const freqA = new Map<string, number>();
  const freqB = new Map<string, number>();
  for (const t of tokensA) freqA.set(t, (freqA.get(t) || 0) + 1);
  for (const t of tokensB) freqB.set(t, (freqB.get(t) || 0) + 1);

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of freqA.entries()) {
    normA += v * v;
    if (freqB.has(k)) dot += v * (freqB.get(k) || 0);
  }
  for (const v of freqB.values()) normB += v * v;
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function splitFallbackChunks(text: string, maxChars = 380): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = '';
  for (const line of lines) {
    if ((current + '\n' + line).length > maxChars && current) {
      chunks.push(current.trim());
      current = line;
    } else {
      current = current ? `${current}\n${line}` : line;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

/**
 * Index a resume into ChromaDB via the Sentence Transformers RAG service.
 */
export async function indexResumeInRAG(
  resumeId: string,
  userId: string,
  resumeText: string,
  title?: string
): Promise<boolean> {
  if (!resumeText || !resumeText.trim()) return false;
  const res = await requestJson<{ success: boolean }>('POST', '/index-resume', {
    resumeId,
    userId,
    title: title || '',
    resumeText
  });
  return Boolean(res?.success);
}

/**
 * Remove a resume's indexed vectors from ChromaDB.
 */
export async function deleteResumeFromRAG(resumeId: string): Promise<void> {
  await requestJson('DELETE', `/resume/${encodeURIComponent(resumeId)}`);
}

/**
 * Retrieve top-k relevant resume chunks (and optional JD chunks) using RAG.
 */
export async function retrieveRelevantContext(params: {
  resumeId: string;
  userId: string;
  query: string;
  topK?: number;
  resumeTextFallback?: string;
  jobDescription?: string;
}): Promise<RetrieveContextOutput> {
  const remote = await requestJson<{
    chunks: RetrievedChunk[];
    jdChunks: { text: string; similarity: number }[];
  }>('POST', '/retrieve', {
    resumeId: params.resumeId,
    userId: params.userId,
    query: params.query,
    topK: params.topK || 5,
    resumeTextFallback: params.resumeTextFallback,
    jobDescription: params.jobDescription
  });

  if (remote && Array.isArray(remote.chunks)) {
    return {
      chunks: remote.chunks,
      jdChunks: remote.jdChunks || [],
      engine: 'chromadb-sentence-transformers'
    };
  }

  // Deterministic TF-IDF/cosine fallback
  const chunks = splitFallbackChunks(params.resumeTextFallback || '')
    .map((text) => ({
      text,
      section: 'resume',
      similarity: Number(fallbackCosineSimilarity(params.query, text).toFixed(4))
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, params.topK || 5);

  const jdChunks = params.jobDescription
    ? splitFallbackChunks(params.jobDescription, 320)
        .map((text) => ({
          text,
          similarity: Number(fallbackCosineSimilarity(params.query, text).toFixed(4))
        }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, 4)
    : [];

  return {
    chunks,
    jdChunks,
    engine: 'tfidf-fallback'
  };
}

/**
 * Run semantic matching between resume and job description via Sentence Transformers + ChromaDB.
 */
export async function computeSemanticJobMatch(params: {
  resumeId: string;
  userId: string;
  resumeText: string;
  jobDescription: string;
  jdSkills: string[];
  resumeSkills: string[];
}): Promise<SemanticMatchOutput> {
  const remote = await requestJson<{
    semanticScore: number;
    skillAnalyses: SemanticSkillAnalysis[];
    alignedChunks: AlignedChunkPair[];
  }>('POST', '/semantic-match', params, 20000);

  if (remote && typeof remote.semanticScore === 'number') {
    return {
      ...remote,
      engine: 'chromadb-sentence-transformers'
    };
  }

  // Deterministic fallback when RAG service is offline
  const resChunks = splitFallbackChunks(params.resumeText);
  const jdChunks = splitFallbackChunks(params.jobDescription, 320);
  const alignedChunks: AlignedChunkPair[] = [];

  for (const jdC of jdChunks) {
    let bestSim = 0;
    let bestRes = resChunks[0] || '';
    for (const resC of resChunks) {
      const sim = fallbackCosineSimilarity(jdC, resC);
      if (sim > bestSim) {
        bestSim = sim;
        bestRes = resC;
      }
    }
    alignedChunks.push({
      jdSnippet: jdC.slice(0, 180),
      resumeSnippet: bestRes.slice(0, 200),
      section: 'resume',
      similarity: Math.round(bestSim * 100)
    });
  }

  alignedChunks.sort((a, b) => b.similarity - a.similarity);
  const avgSim =
    alignedChunks.length > 0
      ? alignedChunks.reduce((acc, item) => acc + item.similarity, 0) / alignedChunks.length
      : 0;
  const semanticScore = Math.min(100, Math.max(0, Math.round(avgSim * 1.45)));

  return {
    semanticScore,
    skillAnalyses: [],
    alignedChunks: alignedChunks.slice(0, 4),
    engine: 'tfidf-fallback'
  };
}

export async function checkRAGHealth(): Promise<{ ok: boolean; model?: string }> {
  const res = await requestJson<{ status: string; model?: string }>('GET', '/health', undefined, 3000);
  if (res?.status === 'ok') {
    return { ok: true, model: res.model };
  }
  return { ok: false };
}
