# AIR-GAPPED DEPLOYMENT GUIDE: XORAS INTEGRITY CORE

## 1. PRE-DEPLOYMENT: ARTIFACT BUNDLING
Before entering the isolated environment, you must bundle the verified clinical baseline.

### **Mandatory Artifacts**
- **Core Runtime**: `XORAS_INTEGRITY_CORE` (Node.js/Next.js).
- **Validation Engine**: `integrity-sentry-core/simulation/sandbox_v1/latency_stress_test.cjs`.
- **Principal Signer**: `XORAS_INTEGRITY_CORE/electron/agency/lib/xoras/Signer.cjs`.

### **Verification Step (Online Environment)**
```bash
# Run final validation to ensure build success
node latency_stress_test.cjs
# Result should be a SIGNED JSON object with 100% Integrity
```

## 2. PHYSICAL TRANSFER (SNEAKERNET)
Transfer the bundled artifacts via an encrypted, sovereign-grade storage device. 

- **Verify Hashes**: Generate and verify SHA-256 hashes for all critical binaries before and after transfer.
- **Wipe Media**: The transfer media must be securely wiped after successful ingestion.

## 3. INITIALIZATION: PRINCIPAL AUTHORITY
Upon first execution in the air-gapped environment, the system will generate its **Principal Identity**.

### **Key Generation Protocol**
The `Signer.cjs` utility will auto-generate an **Ed25519** keypair in `electron/keys/`.

- **Private Key (`principal_private.pem`)**: Locked to `0600` permissions.
- **Public Key (`principal_public.pem`)**: Exported for action verification.

### **Audit Ledger Setup**
The system will initialize `TEST_RESILIENCE.md` as an append-only, tamper-evident record of all signed actions.

## 4. CONTINUOUS INTEGRITY MONITORING
The air-gapped node must run the `latency_stress_test` as part of its operational cadence.

### **Operational Loop**
1. **Validation**: Execute `latency_stress_test.cjs`.
2. **Signing**: The Principal Signer attaches an Ed25519 signature to the validation manifest.
3. **Ledgering**: The signed JSON is appended to the local audit trail.
4. **Telemetry**: Monitor real-time `os` metrics via the Institutional Portal header.

## 5. RECOVERY & DR (DISASTER RECOVERY)
In the event of an integrity drift (e.g., `SENTRY_PULSE: DRIFT`):

1. **Isolation**: Immediately disconnect the node from the internal segment.
2. **Scorched-Earth Reset**: Purge all simulation artifacts (`rm -rf *.json *.log`).
3. **Re-Validation**: Re-run the `latency_stress_test` using the cold-storage backup.

---

**STATUS: DEPLOYMENT_READY | AIR_GAP_CERTIFIED | PRINCIPAL_SIGNED**
