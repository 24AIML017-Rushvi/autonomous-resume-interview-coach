import https from 'https';

export type LLMProvider = 'gemini' | 'openai';

export interface LLMJsonOptions {
  systemPrompt?: string;
  prompt: string;
  temperature?: number;
  timeoutMs?: number;
}

export interface LLMResult<T> {
  data: T;
  provider: LLMProvider;
}

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];

function stripJsonFences(raw: string): string {
  let cleaned = raw.trim();
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/^```json\s*/i, '').replace(/```\s*$/, '');
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```\s*/, '').replace(/```\s*$/, '');
  }
  const firstBrace = cleaned.indexOf('{');
  const firstBracket = cleaned.indexOf('[');
  const lastBrace = cleaned.lastIndexOf('}');
  const lastBracket = cleaned.lastIndexOf(']');

  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket) && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    return cleaned.slice(firstBracket, lastBracket + 1);
  }
  return cleaned;
}

function postHttpsJson(
  hostname: string,
  path: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number
): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(body);
    const req = https.request(
      {
        hostname,
        path,
        method: 'POST',
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
          ...headers
        }
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({ statusCode: res.statusCode || 500, body: data });
        });
      }
    );

    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('LLM request timed out'));
    });

    req.write(postData);
    req.end();
  });
}

async function callGemini(options: LLMJsonOptions, apiKey: string): Promise<string | null> {
  const combinedPrompt = options.systemPrompt
    ? `${options.systemPrompt}\n\n${options.prompt}`
    : options.prompt;

  const payload = {
    contents: [{ parts: [{ text: combinedPrompt }] }],
    generationConfig: {
      temperature: options.temperature ?? 0.25,
      responseMimeType: 'application/json'
    }
  };

  for (const model of GEMINI_MODELS) {
    try {
      const res = await postHttpsJson(
        'generativelanguage.googleapis.com',
        `/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {},
        payload,
        options.timeoutMs ?? 25000
      );

      if (res.statusCode >= 200 && res.statusCode < 300) {
        const parsed = JSON.parse(res.body);
        const text = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text;
      } else {
        console.warn(`[llm.service] Gemini model ${model} returned status ${res.statusCode}`);
      }
    } catch (err: any) {
      console.warn(`[llm.service] Gemini model ${model} error:`, err?.message || err);
    }
  }
  return null;
}

async function callOpenAI(options: LLMJsonOptions, apiKey: string): Promise<string | null> {
  try {
    const res = await postHttpsJson(
      'api.openai.com',
      '/v1/chat/completions',
      { Authorization: `Bearer ${apiKey}` },
      {
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content:
              options.systemPrompt ||
              'You are an expert career coach and ATS specialist. Respond strictly in valid JSON matching the requested schema.'
          },
          { role: 'user', content: options.prompt }
        ],
        temperature: options.temperature ?? 0.25,
        response_format: { type: 'json_object' }
      },
      options.timeoutMs ?? 25000
    );

    if (res.statusCode >= 200 && res.statusCode < 300) {
      const parsed = JSON.parse(res.body);
      return parsed?.choices?.[0]?.message?.content || null;
    }
    console.warn(`[llm.service] OpenAI returned status ${res.statusCode}`);
  } catch (err: any) {
    console.warn('[llm.service] OpenAI error:', err?.message || err);
  }
  return null;
}

/**
 * Generates structured JSON output using configured Gemini or OpenAI API keys.
 * Returns null if no external API key is configured or all providers fail.
 */
export async function generateStructuredJSON<T>(options: LLMJsonOptions): Promise<LLMResult<T> | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (geminiKey) {
    const raw = await callGemini(options, geminiKey);
    if (raw) {
      try {
        const parsed = JSON.parse(stripJsonFences(raw)) as T;
        return { data: parsed, provider: 'gemini' };
      } catch (err) {
        console.warn('[llm.service] Failed to parse Gemini JSON response:', err);
      }
    }
  }

  if (openaiKey) {
    const raw = await callOpenAI(options, openaiKey);
    if (raw) {
      try {
        const parsed = JSON.parse(stripJsonFences(raw)) as T;
        return { data: parsed, provider: 'openai' };
      } catch (err) {
        console.warn('[llm.service] Failed to parse OpenAI JSON response:', err);
      }
    }
  }

  return null;
}
