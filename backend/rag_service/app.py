import os
import re
import math
import threading
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
import chromadb
from sentence_transformers import SentenceTransformer

os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

APP_DIR = os.path.dirname(os.path.abspath(__file__))
CHROMA_DIR = os.path.abspath(os.environ.get("CHROMA_PERSIST_DIR") or os.path.join(APP_DIR, "chroma_db"))
MODEL_NAME = os.environ.get("EMBEDDING_MODEL", "all-MiniLM-L6-v2")
RAG_API_KEY = os.environ.get("RAG_API_KEY", "").strip()

app = FastAPI(title="Resume Coach RAG & Semantic Search Service", version="1.0.0")


@app.middleware("http")
async def verify_api_key(request: Request, call_next):
    if RAG_API_KEY and request.url.path != "/health":
        provided = request.headers.get("x-rag-api-key", "").strip()
        if provided != RAG_API_KEY:
            return JSONResponse(status_code=401, content={"detail": "Invalid or missing RAG API key"})
    return await call_next(request)

# Thread-safe singletons
_model: Optional[SentenceTransformer] = None
_chroma_client: Optional[chromadb.PersistentClient] = None
_init_lock = threading.Lock()


def get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        with _init_lock:
            if _model is None:
                _model = SentenceTransformer(MODEL_NAME)
    return _model


def get_collection():
    global _chroma_client
    if _chroma_client is None:
        with _init_lock:
            if _chroma_client is None:
                os.makedirs(CHROMA_DIR, exist_ok=True)
                _chroma_client = chromadb.PersistentClient(path=CHROMA_DIR)
    return _chroma_client.get_or_create_collection(
        name="resume_chunks",
        metadata={"hnsw:space": "cosine"},
    )


@app.on_event("startup")
def preload_resources():
    get_model()
    get_collection()


SECTION_PATTERNS = [
    ("summary", re.compile(r"^(professional\s+summary|executive\s+summary|summary|profile|about\s+me|objective)\b", re.I)),
    ("experience", re.compile(r"^(work\s+experience|professional\s+experience|experience|employment|internships?)\b", re.I)),
    ("projects", re.compile(r"^(key\s+projects|personal\s+projects|academic\s+projects|projects)\b", re.I)),
    ("skills", re.compile(r"^(technical\s+skills|core\s+competencies|skills|technologies|expertise)\b", re.I)),
    ("education", re.compile(r"^(education|academic\s+background|qualifications)\b", re.I)),
    ("achievements", re.compile(r"^(achievements|awards|honors|accomplishments)\b", re.I)),
    ("certifications", re.compile(r"^(certifications|certificates|licenses)\b", re.I)),
]


def chunk_resume_text(text: str, max_chars: int = 420, overlap: int = 80) -> List[Dict[str, str]]:
    """Section-aware + overlapping chunker for resume text."""
    if not text or not text.strip():
        return []

    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    sections: List[Dict[str, str]] = []
    current_section = "general"
    buffer: List[str] = []

    for line in lines:
        clean_header = re.sub(r"[:\-_#]", "", line).strip()
        matched_sec = None
        if len(line) <= 45 and not line.startswith(("•", "-", "*")):
            for sec_name, pattern in SECTION_PATTERNS:
                if pattern.match(clean_header):
                    matched_sec = sec_name
                    break
        if matched_sec:
            if buffer:
                sections.append({"section": current_section, "text": "\n".join(buffer)})
                buffer = []
            current_section = matched_sec
        else:
            buffer.append(line)

    if buffer:
        sections.append({"section": current_section, "text": "\n".join(buffer)})

    chunks: List[Dict[str, str]] = []
    for sec in sections:
        sec_text = sec["text"].strip()
        if not sec_text:
            continue
        if len(sec_text) <= max_chars:
            chunks.append({"section": sec["section"], "text": sec_text})
        else:
            # Split by sentences/lines with overlap
            start = 0
            while start < len(sec_text):
                end = min(start + max_chars, len(sec_text))
                if end < len(sec_text):
                    # Try breaking on newline or period/space
                    split_idx = max(sec_text.rfind("\n", start, end), sec_text.rfind(". ", start, end))
                    if split_idx > start + 120:
                        end = split_idx + 1
                piece = sec_text[start:end].strip()
                if piece:
                    chunks.append({"section": sec["section"], "text": piece})
                if end >= len(sec_text):
                    break
                start = max(end - overlap, start + 1)

    return chunks


def cosine_sim(a: List[float], b: List[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


class IndexResumeRequest(BaseModel):
    resumeId: str
    userId: str
    title: Optional[str] = ""
    resumeText: str


class RetrieveRequest(BaseModel):
    resumeId: str
    userId: str
    query: str
    topK: int = 5
    resumeTextFallback: Optional[str] = None
    jobDescription: Optional[str] = None


class SemanticMatchRequest(BaseModel):
    resumeId: str
    userId: str
    resumeText: str
    jobDescription: str
    jdSkills: List[str] = []
    resumeSkills: List[str] = []


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_NAME}


@app.post("/index-resume")
def index_resume(req: IndexResumeRequest):
    collection = get_collection()
    # Delete existing chunks for this resumeId
    try:
        existing = collection.get(where={"resumeId": req.resumeId})
        if existing and existing.get("ids"):
            collection.delete(ids=existing["ids"])
    except Exception:
        pass

    chunks = chunk_resume_text(req.resumeText)
    if not chunks:
        return {"success": True, "indexedChunks": 0}

    model = get_model()
    texts = [f"[{c['section'].upper()}] {c['text']}" for c in chunks]
    embeddings = model.encode(texts, normalize_embeddings=True).tolist()

    ids = [f"{req.resumeId}_chunk_{i}" for i in range(len(chunks))]
    metadatas = [
        {
            "resumeId": req.resumeId,
            "userId": req.userId,
            "section": c["section"],
            "chunkIndex": i,
            "title": req.title or "",
        }
        for i, c in enumerate(chunks)
    ]

    collection.upsert(ids=ids, embeddings=embeddings, documents=texts, metadatas=metadatas)
    return {"success": True, "indexedChunks": len(chunks)}


@app.delete("/resume/{resume_id}")
def delete_resume_vectors(resume_id: str):
    collection = get_collection()
    try:
        existing = collection.get(where={"resumeId": resume_id})
        if existing and existing.get("ids"):
            collection.delete(ids=existing["ids"])
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
    return {"success": True, "deletedResumeId": resume_id}


@app.post("/retrieve")
def retrieve_context(req: RetrieveRequest):
    collection = get_collection()
    existing = collection.get(where={"$and": [{"resumeId": req.resumeId}, {"userId": req.userId}]})

    # Auto-index if missing and fallback text provided
    if (not existing or not existing.get("ids")) and req.resumeTextFallback:
        index_resume(
            IndexResumeRequest(
                resumeId=req.resumeId,
                userId=req.userId,
                resumeText=req.resumeTextFallback,
            )
        )
        existing = collection.get(where={"$and": [{"resumeId": req.resumeId}, {"userId": req.userId}]})

    if not existing or not existing.get("ids"):
        return {"chunks": [], "jdChunks": []}

    model = get_model()
    query_emb = model.encode([req.query], normalize_embeddings=True).tolist()[0]
    n_results = min(max(1, req.topK), len(existing["ids"]))

    results = collection.query(
        query_embeddings=[query_emb],
        n_results=n_results,
        where={"$and": [{"resumeId": req.resumeId}, {"userId": req.userId}]},
        include=["documents", "metadatas", "distances"],
    )

    chunks_out: List[Dict[str, Any]] = []
    docs = (results.get("documents") or [[]])[0]
    metas = (results.get("metadatas") or [[]])[0]
    dists = (results.get("distances") or [[]])[0]
    for doc, meta, dist in zip(docs, metas, dists):
        similarity = round(max(0.0, min(1.0, 1.0 - float(dist))), 4)
        chunks_out.append({
            "text": doc,
            "section": meta.get("section", "general"),
            "similarity": similarity,
        })

    jd_chunks_out: List[Dict[str, Any]] = []
    if req.jobDescription and req.jobDescription.strip():
        jd_chunks = chunk_resume_text(req.jobDescription, max_chars=360, overlap=60)
        if jd_chunks:
            jd_texts = [c["text"] for c in jd_chunks]
            jd_embs = model.encode(jd_texts, normalize_embeddings=True).tolist()
            scored_jd = [
                {"text": t, "similarity": round(max(0.0, cosine_sim(query_emb, emb)), 4)}
                for t, emb in zip(jd_texts, jd_embs)
            ]
            scored_jd.sort(key=lambda x: x["similarity"], reverse=True)
            jd_chunks_out = scored_jd[:min(4, len(scored_jd))]

    return {"chunks": chunks_out, "jdChunks": jd_chunks_out}


@app.post("/semantic-match")
def semantic_match(req: SemanticMatchRequest):
    # Ensure resume is indexed in ChromaDB
    index_resume(
        IndexResumeRequest(
            resumeId=req.resumeId,
            userId=req.userId,
            resumeText=req.resumeText,
        )
    )

    model = get_model()
    resume_chunks = chunk_resume_text(req.resumeText)
    jd_chunks = chunk_resume_text(req.jobDescription, max_chars=360, overlap=60)

    if not resume_chunks or not jd_chunks:
        return {
            "semanticScore": 0,
            "skillAnalyses": [],
            "alignedChunks": [],
        }

    res_texts = [c["text"] for c in resume_chunks]
    jd_texts = [c["text"] for c in jd_chunks]

    res_embs = model.encode(res_texts, normalize_embeddings=True).tolist()
    jd_embs = model.encode(jd_texts, normalize_embeddings=True).tolist()

    # For each JD chunk, find best matching resume chunk
    jd_best_sims: List[float] = []
    aligned_pairs: List[Dict[str, Any]] = []
    for jd_t, jd_e in zip(jd_texts, jd_embs):
        best_sim = -1.0
        best_res_text = ""
        best_sec = "general"
        for idx, res_e in enumerate(res_embs):
            sim = cosine_sim(jd_e, res_e)
            if sim > best_sim:
                best_sim = sim
                best_res_text = res_texts[idx]
                best_sec = resume_chunks[idx]["section"]
        jd_best_sims.append(max(0.0, best_sim))
        aligned_pairs.append({
            "jdSnippet": jd_t[:180],
            "resumeSnippet": best_res_text[:200],
            "section": best_sec,
            "similarity": round(max(0.0, best_sim) * 100),
        })

    aligned_pairs.sort(key=lambda x: x["similarity"], reverse=True)

    # Scale cosine similarity (typical MiniLM range 0.20..0.75 for resume-JD) into 0-100 intuitive score
    avg_sim = sum(jd_best_sims) / max(1, len(jd_best_sims))
    semantic_score = int(round(max(0.0, min(100.0, ((avg_sim - 0.15) / 0.58) * 100.0))))

    # Skill-level semantic matching for partial vs matched vs missing
    skill_analyses: List[Dict[str, Any]] = []
    if req.jdSkills:
        jd_skill_embs = model.encode(req.jdSkills, normalize_embeddings=True).tolist()
        res_skill_embs = (
            model.encode(req.resumeSkills, normalize_embeddings=True).tolist()
            if req.resumeSkills
            else []
        )

        for s_idx, skill in enumerate(req.jdSkills):
            s_emb = jd_skill_embs[s_idx]
            # Check similarity against candidate's explicit skills
            best_skill_sim = 0.0
            best_matched_with = ""
            for r_idx, r_skill in enumerate(req.resumeSkills):
                sim = cosine_sim(s_emb, res_skill_embs[r_idx])
                if sim > best_skill_sim:
                    best_skill_sim = sim
                    best_matched_with = r_skill

            # Also check similarity against resume chunks
            best_chunk_sim = 0.0
            for res_e in res_embs:
                sim = cosine_sim(s_emb, res_e)
                if sim > best_chunk_sim:
                    best_chunk_sim = sim

            combined_sim = max(best_skill_sim, best_chunk_sim * 0.92)
            skill_analyses.append({
                "skill": skill,
                "matchedWith": best_matched_with or None,
                "similarity": round(combined_sim, 4),
            })

    return {
        "semanticScore": semantic_score,
        "skillAnalyses": skill_analyses,
        "alignedChunks": aligned_pairs[:4],
    }


if __name__ == "__main__":
    import uvicorn
    host = os.environ.get("RAG_HOST", "0.0.0.0")
    port = int(os.environ.get("PORT") or os.environ.get("RAG_PORT") or "8001")
    uvicorn.run(app, host=host, port=port)
