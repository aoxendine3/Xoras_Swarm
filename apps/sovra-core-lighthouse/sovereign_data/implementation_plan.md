# Goal Description: Autonomous Self-Healing Test Telemetry Engine

Instead of setting up standard, isolated unit testing, we are thinking outside the box by integrating **Vitest** directly into our **Self-Healing Sentinel Daemon**. Every unit test run will export a complete JSON telemetry report. The Sentinel Daemon will actively parse this report, log any failures into a permanent cryptographic remediation ledger (ensuring we "document and learn from them" as requested), and trigger auto-remediation alerts.

```mermaid
graph TD
    A[npm test] --> B[Vitest Execution]
    B --> C[test_report.json Output]
    C --> D[Sentinel Daemon Scan]
    D -- Failures Detected --> E[Log to remediation_ledger.json]
    E --> F[Trigger Self-Healing Ingestion/Repairs]
    D -- All Pass --> G[Set Health Status: OPTIMAL]
```

## User Review Required

> [!IMPORTANT]
> The test command in `package.json` will be configured to output JSON reports: `vitest run --reporter=default --reporter=json --outputFile=sovereign_data/sovra_sovereign/test_report.json`. This maintains default console output while writing structured log data for the sentinel to digest.

## Open Questions

*None at this time.*

## Proposed Changes

---

### Component: Package & Script Configurations (sovra-core-lighthouse)

#### [MODIFY] [package.json](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/package.json)
- Add dependency `vitest`.
- Update script: `"test": "vitest run --reporter=default --reporter=json --outputFile=sovereign_data/sovra_sovereign/test_report.json"`.

#### [NEW] [vitest.config.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/vitest.config.ts)
- Configure test directories and options.

---

### Component: Sentinel Telemetry Integration (sovra-core-lighthouse)

We will update the sentinel daemon to ingest Vitest JSON reports, log failures, and track system health.

#### [MODIFY] [self_healing_sentinel.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/src/scripts/self_healing_sentinel.ts)
- Implement `auditUnitTestReport()`:
  - Read `sovereign_data/sovra_sovereign/test_report.json`.
  - Parse success/failure metrics.
  - If failures exist, extract the test name, file path, and stack trace, and log them to `sovereign_data/sovra_sovereign/remediation_ledger.json`.
- Integrate `auditUnitTestReport` into the sentinel runtime cycle and the final health markdown output.

---

### Component: Test Suite Modernization (sovra-core-lighthouse)

Unify the existing test dialects into the Vitest assertion format.

#### [MODIFY] [fortress.test.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/tests/fortress.test.ts)
- Change import from `@jest/globals` to `vitest`.

#### [MODIFY] [vanguard.test.ts](file:///Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/tests/vanguard.test.ts)
- Port native `node:test` assertions to Vitest format.

## Verification Plan

### Automated Tests
- Run `npm install --save-dev vitest` to download the testing framework.
- Run `npm test` to verify that all test suites execute and generate `sovereign_data/sovra_sovereign/test_report.json`.
- Run `npx tsx src/scripts/self_healing_sentinel.ts --once` to confirm that the sentinel successfully parses the test report and integrates its status into `sovereign_data/SENTINEL_HEALTH_REPORT.md`.
