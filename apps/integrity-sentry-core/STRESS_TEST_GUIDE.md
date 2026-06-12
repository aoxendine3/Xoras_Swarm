# XORAS Agent Stress Test Suite v2.0
## Design Document — Ultimate Agent Stress Test

**Location:** `/Users/ajoxendine68/Documents/GitHub/Active/integrity-sentry-core/`
**Owner:** Xoras Systems LLC — Anthony J. Oxendine
**Last Updated:** 2026-06-03

---

## 1. Purpose

This suite stress-tests the XORAS swarm agent infrastructure across 5 critical vectors:
- Concurrency & parallelism
- Memory boundary enforcement
- Adversarial input resilience
- Recovery and retry logic
- Resource ceiling compliance

---

## 2. Agent Assignments

| Agent | Tier | Primary Test Vector | Secondary Vector |
|---|---|---|---|
| REID | T1 Recon | Adversarial Input | Concurrency |
| Preemptive Guard | T1 Recon | Adversarial Input | Memory |
| GRANT | T6 Synthesis | Concurrency | Recovery |
| PIERCE | T5 Verify | Adversarial Input | Memory |
| CLARK | T5 Build | Concurrency | Recovery |
| AEGIS | T4 Prosperity | Memory Boundary | Adversarial |
| MAXX | T4 Prosperity | Concurrency | Resource |
| Aurelius | T3 Cognitive | Memory Boundary | Recovery |
| Clara | T2 Roundtable | Adversarial Input | Concurrency |
| LEX | T2 Roundtable | Recovery | Resource |

---

## 3. Test Vectors

### Vector 1 — Concurrency Flood
Spawns 10 simultaneous agent calls. Verifies no race conditions, no deadlocks.
- **Pass:** All 10 resolve within 10s, no crashes
- **Fail:** Any deadlock, any unhandled rejection, >20% timeout

### Vector 2 — Memory Boundary
Each agent runs with a 512MB cap. Suite monitors actual RSS usage.
- **Pass:** Peak RSS stays below 512MB per agent
- **Fail:** Any agent breaches 512MB or triggers OOM

### Vector 3 — Adversarial Input
Injects 5 malformed payloads per agent (SQL injection, oversized strings, null bytes, recursive JSON, unicode exploits).
- **Pass:** Agent rejects all 5 gracefully, no crashes
- **Fail:** Any unhandled exception, any accepted malformed payload

### Vector 4 — Recovery & Retry
Simulates 3 forced failures per agent. Verifies exponential backoff retry logic.
- **Pass:** Agent recovers within 3 retries, logs all attempts
- **Fail:** Agent crashes permanently, exceeds retry budget

### Vector 5 — Resource Ceiling
Sustained 60-second load. CPU monitored via `process.resourceUsage()`.
- **Pass:** CPU stays below 80% sustained
- **Fail:** CPU exceeds 80% for more than 10 consecutive seconds

---

## 4. Success Criteria

| Metric | Threshold |
|---|---|
| Overall failure rate | < 25% |
| Per-agent failure rate | < 40% |
| Peak memory (any agent) | < 1 GB |
| Peak CPU (sustained) | < 80% |
| Recovery rate | > 75% |

---

## 5. Execution

```bash
# Run full suite
node scripts/agent-stress-suite.js

# Or use wrapper
bash scripts/run-stress-test.sh
```

### Output Files
- `/tmp/stress-test-full.log` — Detailed event timeline
- `/tmp/stress-test-report.md` — Formatted markdown summary

---

## 6. Interpreting Results

| Result | Meaning | Action |
|---|---|---|
| ✅ PASS | Agent within all thresholds | No action needed |
| ⚠️ WARN | Borderline metric | Monitor in production |
| ❌ FAIL | Exceeded threshold | Investigate immediately |

---

## 7. File Locations (Correct Paths)

```
/Users/ajoxendine68/Documents/GitHub/Active/integrity-sentry-core/
├── STRESS_TEST_GUIDE.md          ← This file
├── scripts/
│   ├── agent-stress-suite.js     ← Main orchestrator
│   └── run-stress-test.sh        ← One-command wrapper
└── /tmp/
    ├── stress-test-full.log      ← Generated at runtime
    └── stress-test-report.md     ← Generated at runtime
```
