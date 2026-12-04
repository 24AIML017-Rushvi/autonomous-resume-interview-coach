FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TOKENIZERS_PARALLELISM=false \
    HF_HOME=/app/hf_cache \
    CHROMA_PERSIST_DIR=/app/chroma_db \
    EMBEDDING_MODEL=all-MiniLM-L6-v2 \
    RAG_HOST=0.0.0.0 \
    PORT=8001

WORKDIR /app

RUN mkdir -p /app/hf_cache /app/chroma_db && chmod -R 777 /app/hf_cache /app/chroma_db

COPY requirements.txt .

# Install CPU-only PyTorch first to avoid multi-GB CUDA downloads on cloud hosts
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu && \
    pip install --no-cache-dir -r requirements.txt

# Pre-cache the embedding model into the image to minimize cold-start latency
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('all-MiniLM-L6-v2')" && \
    chmod -R 777 /app/hf_cache

COPY app.py .

EXPOSE 8001

CMD ["python", "app.py"]
