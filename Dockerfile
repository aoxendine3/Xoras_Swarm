# Base image with Node.js and Python
FROM node:20-bullseye-slim

# Install Python and build dependencies
RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    python3-venv \
    curl \
    git \
    && rm -rf /var/lib/apt/lists/*

# Set environment variables
ENV PYTHONUNBUFFERED=1
ENV PYTHONPATH="/app/apps/sovra-core-lighthouse"
ENV PATH="/app/venv/bin:$PATH"

WORKDIR /app

# Copy application files
COPY . /app

# Setup Python virtual environment and dependencies
RUN python3 -m venv /app/venv
RUN if [ -f "/app/apps/sovra-core-lighthouse/requirements.txt" ]; then \
      /app/venv/bin/pip install --no-cache-dir -r /app/apps/sovra-core-lighthouse/requirements.txt; \
    fi

# Install Node dependencies
RUN if [ -f "/app/apps/sovra-core-lighthouse/package.json" ]; then \
      cd /app/apps/sovra-core-lighthouse && npm install; \
    fi

# Default command: runs the Sovereign API server
CMD uvicorn sovra.api.server:app --host 0.0.0.0 --port ${PORT:-8080}
