# Stage 2: Production Dockerfile
FROM node:20-slim AS base

# Install build dependencies for native modules (e.g. better-sqlite3)
RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files
COPY package.json package-lock.json* pnpm-lock.yaml* ./

# Install packages
RUN npm install -g pnpm && \
    if [ -f pnpm-lock.yaml ]; then pnpm install --frozen-lockfile; \
    elif [ -f package-lock.json ]; then npm ci; \
    else npm install; fi

# Copy application source code
COPY . .

# Run target typescript files using tsx by default
CMD ["npx", "tsx", "scripts/LiveFireAffiliateEngine.ts"]
