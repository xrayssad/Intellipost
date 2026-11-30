FROM python:3.11-slim-bookworm

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UPLOAD_DIR=/app/uploads

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        poppler-utils \
        libglib2.0-0 \
        libgomp1 \
        libgl1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.deploy.txt .
RUN pip install --no-cache-dir --timeout 180 --retries 10 -r requirements.deploy.txt

COPY app ./app
COPY seed.py seed_hosted.py ./
RUN mkdir -p /app/uploads

EXPOSE 8000
CMD ["sh", "-c", "python seed_hosted.py && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
