# Stage 1: Build environment
FROM python:3.11-slim AS builder

WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Stage 2: Minimal runtime environment
FROM python:3.11-slim

# Create a non-root user for security
RUN useradd -m -s /bin/bash nexususer

WORKDIR /app

# Copy installed dependencies from builder
COPY --from=builder /usr/local/lib/python3.11/site-packages/ /usr/local/lib/python3.11/site-packages/
COPY --from=builder /usr/local/bin/ /usr/local/bin/

# Copy application code
COPY backend/ /app/backend/

# Create the sandbox directory and ensure nexususer owns it
RUN mkdir -p /tmp/nexus_api_sandbox && chown nexususer:nexususer /tmp/nexus_api_sandbox

# Drop root privileges
USER nexususer

# Expose the API port
EXPOSE 8000

# Start the Fast API server
CMD ["uvicorn", "backend.api:app", "--host", "0.0.0.0", "--port", "8000"]
