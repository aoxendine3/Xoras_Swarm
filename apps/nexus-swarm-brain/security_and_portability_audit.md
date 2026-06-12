# SOVRA Core Security, Privacy & Portability Audit

This document details the analysis of the current cryptographic handshake protocol, identifies critical areas for improvement in security and privacy, and outlines a strategy for de-platforming host-specific (macOS) dependencies to achieve cloud reproducibility.

---

## 1. Handshake Integrity & Cryptographic Mismatch

The `X-SOVRA-DEEP-LOCK` handshake mechanism is currently fragmented across multiple files, introducing validation gaps and code duplication:

| File | Signed Claims | Expected Claims | Key Secret Source | Algorithm | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **[pulse/route.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/app/api/handshake/pulse/route.ts)** | N/A (Consumes Edge) | N/A (Verifies IP / Header) | `HANDSHAKE_SECRET` | HS256 | Route router entrypoint. |
| **[Handshake.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/lib/auth/Handshake.ts)** | `{ origin: 'XORAS_CORE', identity: 'APEX_SENTINEL' }` | `{ origin: 'XORAS_CORE', identity: 'APEX_SENTINEL' }` | `process.env.HANDSHAKE_SECRET` (fallback default) | HS256 | Used for standard server-side APIs. |
| **[HandshakeEdge.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/lib/auth/HandshakeEdge.ts)** | `{ sovereign: 'SOVRA_CORE' }` | `{ sovereign: 'SOVRA_CORE' }` | `process.env.HANDSHAKE_SECRET` (fallback default) | HS256 | Optimized for Edge runtime. |
| **[DeepLockCore.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/lib/auth/DeepLockCore.ts)** | N/A (Verification only) | `{ sovereign: 'SOVRA_APEX' }` (via Hash comparison) | `HANDSHAKE_SECRET` or fallbacks | HS256 | Includes JTI replay check via `SOVRADB` |
| **[SOVRADeepLock.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/lib/security/SOVRADeepLock.ts)** | `{ sovereign: 'SOVRA_CORE', jti: string }` | `{ sovereign: 'SOVRA_CORE' }` | `process.env.HANDSHAKE_SECRET` (hex fallback) | HS256 | Uses `jsonwebtoken` instead of `jose`. |
| **[SOVRAShield.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/lib/apex/SOVRAShield.ts)** | HMAC-SHA256 of `'SOVRA_MANEUVER'` | HMAC-SHA256 of `'SOVRA_MANEUVER'` | `options.secret` or fallback | HMAC-SHA256 | Non-JWT implementation. |

### Major Security Issues Found:
1. **Payload Incompatibility**: An API using `Handshake.ts` for validation will fail if passed a token created by `HandshakeEdge.ts` because the expected claims (`origin`/`identity` vs `sovereign`) do not match.
2. **Entropy Fallbacks**: Multiple files contain fallback hardcoded secrets. If the environment variable `HANDSHAKE_SECRET` is unset, the app uses weak default strings, presenting a major vulnerability in staging or production.
3. **Library Fragmentation**: Some files use `jose` (edge-compatible) while others use `jsonwebtoken` or Node's `crypto` module (blocking Next.js edge runtime deployments).

---

## 2. Hardening Security & Privacy (What More Can Be Done)

### A. Unified Cryptographic Handshake Protocol
* **Single Source of Truth**: Refactor the codebase to use `jose` uniformly for Edge/Node compatibility. 
* **Harmonized Claims**: Standardize the JWT claims schema:
  ```json
  {
    "iss": "SOVRA_CORE",
    "sub": "SOVEREIGN_NODE",
    "jti": "<UUID_v4>",
    "iat": 1717610000,
    "exp": 1717610060
  }
  ```
* **Enforce Zero-Fallback Secrets**: Modify initializers to throw a hard error in production if `HANDSHAKE_SECRET` is not set or has less than 256 bits of entropy.

### B. High-Fidelity Privacy & Defense In Depth
* **Dynamic Replay Ledger (JTI tracking)**: Store processed JTI values in a high-speed in-memory store (e.g., Redis or an Edge KV store like Cloudflare KV) with an expiration TTL matching the JWT lifetime (e.g., 60 seconds). Any token re-submitted within its expiration window is immediately rejected.
* **Double-Blind Handshake (Asymmetric Encryption)**: Upgrade the handshake from symmetric `HS256` (shared secret) to asymmetric `ES256` (ECDSA) or `EdDSA` (Ed25519). The client signs the handshake using a private key, and the server validates it using a public key. The server private key is never exposed to external clients or edge gateways.
* **WireGuard / Overlay Security**: Deploy admin endpoints exclusively on a private network overlay (e.g., Tailscale, Netbird, or standard WireGuard). Even if a malicious actor acquires a valid handshake token, they cannot route packets to the server API endpoints without being authenticated to the private wire mesh.

---

## 3. Infrastructure Portability (De-platforming macOS)

To ensure the ecosystem is fully reproducible, containerized, and deployable on any platform, we must move away from local-only assets and OS-specific assumptions:

```mermaid
graph TD
    subgraph Local Developer Machine (macOS/Linux/Windows)
        A[Git Codebase] -->|git push| B[GitHub Repository]
    end

    subgraph CI/CD (GitHub Actions)
        B -->|Trigger Build| C[Docker Multi-Stage Build]
        C -->|Security Linter| D[Snyk / Trivy Scan]
        D -->|Push Image| E[Container Registry GHCR/GAR]
    end

    subgraph Cloud Spaces (Linux VPS / Serverless)
        E -->|Deploy Container| F[Google Cloud Run / AWS ECS]
        F -->|Reads Secrets| G[Secret Manager GCP/AWS]
        F -->|Queries DB| H[Serverless PostgreSQL Neon/Supabase]
    end
```

### Key Execution Steps for Cloud/Edge Migration:

1. **Dockerization (Multi-stage Container)**:
   Create a standard `Dockerfile` that works identically on Linux servers, macOS (via Docker Desktop/OrbStack), and Windows (WSL2):
   ```dockerfile
   # Stage 1: Dependency builder
   FROM node:20-alpine AS builder
   WORKDIR /app
   COPY package.json pnpm-lock.yaml ./
   RUN corepack enable && pnpm install --frozen-lockfile
   COPY . .
   RUN pnpm build

   # Stage 2: Production runner
   FROM node:20-alpine AS runner
   WORKDIR /app
   ENV NODE_ENV=production
   COPY --from=builder /app/public ./public
   COPY --from=builder /app/.next ./.next
   COPY --from=builder /app/node_modules ./node_modules
   COPY --from=builder /app/package.json ./package.json
   EXPOSE 3000
   CMD ["npm", "start"]
   ```

2. **Decouple SQLite Persistence**:
   SQLite stores data in a local file (e.g., `prospects.db`). Ephemeral cloud platforms (like Google Cloud Run or AWS Fargate) spin instances up and down, wiping local files.
   * **Action**: Migrate standard relational tables (trading records, lead database, threat ledger) to a serverless Postgres option (e.g., Supabase, Neon, or Firebase Data Connect/Postgres).

3. **Edge Optimization**:
   Deploy compute-heavy operations (like RAG embeddings or main web rendering) to traditional container hosting, while offloading authentication, rate limiting, and handshake validation directly to Edge networks (Cloudflare Workers, Vercel Edge). This guarantees sub-millisecond response times globally and removes cold starts.

4. **Automated Provisioning (Terraform/IaC)**:
   Write simple Terraform configurations or Docker Compose manifests so any developer can stand up the entire environment (database, web apps, cache layers) with a single command on any machine.
