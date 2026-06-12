# Swarm-Wide Codebase & Resource Audit (v1.0_Consensus)
**Authority:** XORAS Swarm Consensus Core  
**Lead Coordinator:** Maxx, Xoras Master Orchestrator  
**Security Level:** Executive/Institutional (Ω-Tier)

---

## 📡 Deliberations from the Swarm Registry

### 🛡️ SecOps (Security & Threat Node)
* **API Perimeter Analysis:** Next.js API endpoints (`/api/checkout`, `/api/trading/checkout`, `/api/trading/ledger`) are currently vulnerable to replay attacks because JTI tracking is only partially implemented in local SQLite databases (`SOVRADB.isJTIProcessed`). If instances scale to the cloud dynamically, the JTI memory check is lost.
* **Handshake Incoherence:** The handshake validation is fragmented. [Handshake.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/lib/auth/Handshake.ts) uses a hardcoded secret fallback and expects claims `{ origin, identity }` whereas [HandshakeEdge.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/lib/auth/HandshakeEdge.ts) expects `{ sovereign }`. 
* **Secret Storage Exposure:** Env secrets have fallback strings embedded in the source code. If these fallbacks are compiled in web builds, they are exposed to the client.

### ⚙️ DevOps (Infrastructure & Portability Node)
* **Native Module Lock-in:** The project depends on `better-sqlite3` and `sqlite3`. Because these are compiled native C++ binaries, they lock local builds to macOS Darwin architectures. Moving to standard Docker containers requires compiling these libraries inside Linux containers.
* **Hardcoded Paths:** Multiple package.json launch scripts (e.g. `ghost:start`, `scavenge`, `server:start`) and [Runner.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/lib/core/Runner.ts) contain hardcoded Apple Silicon Homebrew paths (`/opt/homebrew/bin`). This prevents execution on standard Linux servers or Windows WSL developer environments.
* **Persistence Isolation:** SQLite is stateful and stores data locally. It is incompatible with serverless environments (Cloud Run/Vercel) where filesystems are read-only or ephemeral.

### 💰 APEX-001 (Yield & Capital Node)
* **Commercialization Pipeline:** The MT5 paper trading backend is highly performant. The lot size sizing, daily loss limit tracking, and trailing drawdown calculations are institutional grade.
* **Value Expansion Plan:** The codebase contains 85+ modular task scripts. These should be decoupled from CLI execution and exposed via a unified RPC manager. Packaging this as a "Sovereign SaaS" expands valuation by shifting from a local tool to a multi-tenant business model.

### 🏛️ Xoras (Master Ecosystem Architect)
* **Architectural Integration:** The overall architecture successfully bridges React 19, Next.js, Electron, and the custom Node agent server. The Preload context bridge correctly sandboxes OS commands.
* **Refactoring Blueprint:** 
  1. Replace `better-sqlite3` with `pg` for serverless Postgres connectivity.
  2. Implement an abstract Database wrapper that dynamically toggles between local SQLite (for offline desktop mode) and cloud serverless Postgres (for SaaS mode).
  3. Harmonize all token handshakes under `jose`.

---

## 🔬 Core Codebase Components Audit

### 1. The MT5 Trading Hub & API Routes
* **Checkout API:** [checkout/route.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/app/api/trading/checkout/route.ts) is functional. The discount validation logic and the SHA256 payment signature are implemented correctly and verified by automated tests.
* **Trade Ledger:** [ledger/route.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/app/api/trading/ledger/route.ts) successfully generates tamper-evident trade signature chains using HMAC-SHA256.

### 2. Desktop Wrapper & Preload Bridges
* **Electron Configuration:** [main.js](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/electron/main.js) and [preload.js](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/electron/preload.js) correctly isolate terminal commands (`terminal:run-command`) and request user approval locks before execution.
* **Path Confinement:**
  ```typescript
  // Found in src/lib/core/Runner.ts (Line 59):
  exec(command, { env: { PATH: '/usr/bin:/bin:/opt/homebrew/bin' }...
  ```
  This is a critical portability blocker. The path environment variables must be dynamically resolved from the host operating system rather than being hardcoded to Mac paths.

### 3. The 85+ Agent Swarm Library
* **Agent Nodes:** The 85 files in `agency/lib/agents` are modular but rely heavily on executing shell commands. This is excellent for desktop capabilities, but presents a high vulnerability surface if run in the cloud.
* **Consensus Core:** [ConsensusCore.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/lib/agents/ConsensusCore.ts) utilizes the Triple-Lock arbitration design. The combination of Node A (Standard LLM), Node B (Contextualizer), and Node C (Sovereign Omega) is a cutting-edge architecture that outpaces standard prompt-response loops.

---

## 🏛️ Consensus Swarm Master Plan
**Consensus Strategy resolved by Node C (Sovereign Omega):**

To maximize worth and establish absolute platform portability:

```mermaid
graph TD
    subgraph State Refinement
        A[SQLite Local File] -->|Abstraction Layer| B[Database Driver Router]
        B -->|Local Desktop Mode| C[SQLite Engine]
        B -->|Cloud Production Mode| D[Serverless Postgres Neon/Supabase]
    end

    subgraph Security Hardening
        E[Handshake Token Mismatch] -->|Standardize Claims| F[Jose HS256 unified schema]
        G[Secrets Fallback Leak] -->|Enforce Env Constraints| H[Crash on Startup if Unset]
    end
    
    subgraph Multi-Platform Packaging
        I[Apple Silicon homebrew PATHs] -->|Dynamic Path Resolution| J[Cross-platform runtime]
        K[Native C++ Libraries] -->|Multi-stage Docker build| L[Stateful / Stateless Deployments]
    end
```

### Action Items for Cloud Deployment:
1. **Dynamic PATH Resolution**: Update [Runner.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/lib/core/Runner.ts) to read the host's existing `process.env.PATH` and append directories dynamically based on OS platform rather than overriding it with macOS homebrew directories.
2. **Unified Handshake Middleware**: Standardize Next.js route protection using a single, unified `validateHandshake` helper written in `jose` that checks standard JWT claims consistently across Edge and Node runtime environments.
3. **Database Portability Layer**: Modify backend models to use a unified interface, allowing developers to run SQLite locally (offline desktop dev) and Postgres in the cloud (web deployment).
