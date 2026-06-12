#!/usr/bin/env python3
"""
================================================================================
                    XORAS SYSTEMS LLC — PROPRIETARY PIPELINE
          (Unified Sovereign Clinical Decision Pipeline - Version 1.0)
================================================================================
Sequential clinical decision engine that:
1. Accepts unified patient intake vectors (Genomic profile, HLA, renal GFR, weight, age)
2. Executes model chain sequentially (MHCPredictor -> EscapeTransformer -> SparingRegressor)
3. Formulates precise clinical treatment protocols and kidney-sparing infusions
4. Logs cryptographically signed decisions to local SQLite audit ledgers
================================================================================
"""

import os
import sys
import json
import sqlite3
import hashlib
import hmac
import time
import random
from datetime import datetime, timezone

# Import our ground-up sovereign models
try:
    from core.xoras_sovereign_models import XorasMHCPredictor, XorasEscapeTransformer, XorasSparingRegressor
except ImportError:
    # Fallback pathing support
    from xoras_sovereign_models import XorasMHCPredictor, XorasEscapeTransformer, XorasSparingRegressor

class XorasUSCDP:
    def __init__(self, db_path: str = "sovra_sovereign.db"):
        self.db_path = db_path
        self.mhc_model = XorasMHCPredictor()
        self.escape_model = XorasEscapeTransformer()
        self.sparing_model = XorasSparingRegressor()
        self.secret_key = b"xoras_systems_secret_key_12345"
        self._initialize_audit_table()

    def _initialize_audit_table(self):
        """Creates the local sovereign database table for the cryptographic audit trail."""
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            cursor.execute("PRAGMA journal_mode=WAL;")
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS clinical_audit_trail (
                    decision_id TEXT PRIMARY KEY,
                    timestamp TEXT,
                    patient_hash TEXT,
                    peptide TEXT,
                    hla_allele TEXT,
                    gfr_score REAL,
                    treatment_protocol TEXT,
                    signature TEXT
                );
            """)
            conn.commit()
            conn.close()
        except Exception as e:
            print(f"[-] Failed to initialize database audit table: {e}")

    def _get_keychain_salt(self) -> str:
        """Dynamic secure salt resolution from macOS Keychain."""
        import subprocess
        try:
            cmd = ["security", "find-generic-password", "-a", "swarm_core_salt", "-s", "xoras_swarm", "-w"]
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=2)
            if res.returncode == 0:
                return res.stdout.strip()
        except Exception:
            pass
        return "default_workstation_local_salt_mock_value"

    def execute_pipeline(self, 
                         patient_id: str,
                         peptide: str, 
                         hla_allele: str, 
                         gfr: float, 
                         serum_creatinine: float, 
                         weight_kg: float, 
                         age: float,
                         target_alpha_dose_mbq: float = 150.0) -> dict:
        """
        Executes the full clinical model chain sequentially, passing context
        from genomic targets to biophysical dose optimization.
        """
        # Step 0: Patient Identification Hashing (HIPAA Sovereign Isolation)
        patient_hash = hashlib.sha256(patient_id.encode("utf-8")).hexdigest()[:12]
        
        # Step 1: Neoantigen Binding Evaluation
        base_affinity = self.mhc_model.predict_affinity(peptide, hla_allele)
        is_binder = base_affinity <= 500.0
        binding_status = "STABLE BINDER" if base_affinity <= 50.0 else ("WEAK BINDER" if is_binder else "NON-BINDER")
        
        # Step 2: Somatic Evolutionary Escape prediction
        escape_variants = []
        if is_binder:
            escape_variants = self.escape_model.predict_escape_sequence(peptide)
            
        # Step 3: Biophysical Dose Sparing Optimization
        # GFR Adjustment: If GFR is low (<60 mL/min), we dynamically scale the amino acid protective dose
        # to maximize proximal convoluted tubule megalin saturation and adjust lead-times
        base_lysine_dose = 400.0 # mg/kg standard bolus
        if gfr < 60.0:
            # Low GFR requires extended protective shielding and adjusted infusion rate
            lysine_infusion_target = base_lysine_dose * 1.25 # Increase shield dose
            gfr_warning = "Renal GFR impairment detected. Scaling L-Lysine shield dose by 25% to maximize saturation."
        else:
            lysine_infusion_target = base_lysine_dose
            gfr_warning = "Renal GFR within nominal parameters. Standard shielding protocol active."
            
        sparing_results = self.sparing_model.predict_sparing_parameters(
            weight_kg=weight_kg,
            age=age,
            radio_mbq=target_alpha_dose_mbq,
            lysine_dose_mg_kg=lysine_infusion_target
        )
        
        # Adjust optimal delay based on creatinine clearance indicators
        optimal_delay = sparing_results["optimal_lysine_infusion_lead_time_minutes"]
        if serum_creatinine > 1.2:
            optimal_delay += 10.0 # Extend infusion lead time for slower clearance
            
        # Step 4: Synthesize Treatment Protocol Output
        preemptive_cocktail = [peptide]
        for esc in escape_variants:
            preemptive_cocktail.append(esc["mutated_peptide"])
            
        protocol = {
            "primary_neoantigen": peptide,
            "target_loci": hla_allele,
            "mhc_binding_affinity_nm": base_affinity,
            "binding_classification": binding_status,
            "preemptive_targets_cocktail": preemptive_cocktail,
            "therapeutic_radionuclide": "Lead-212 (212Pb) Alpha Theranostic",
            "recommended_activity_mbq": target_alpha_dose_mbq,
            "megalin_shield_lysine_dose_mg_kg": lysine_infusion_target,
            "pre_infusion_timing_minutes": optimal_delay,
            "estimated_renal_sparing_reduction": f"{sparing_results['predicted_renal_uptake_reduction_percent']}%",
            "safety_status": sparing_results["sparing_envelope_safety_status"],
            "renal_gfr_alert": gfr_warning
        }
        
        # Step 5: Cryptographic Audit Trail Signature Generation
        decision_id = f"DEC-{int(time.time())}-{random.randint(100, 999)}"
        timestamp = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        
        # Sign decision log to prevent database tampering
        msg = f"{decision_id}:{timestamp}:{patient_hash}:{peptide}:{hla_allele}:{gfr}:{json.dumps(protocol)}"
        salt = self._get_keychain_salt()
        derived_key = hashlib.sha256(self.secret_key + salt.encode("utf-8")).digest()
        signature = hmac.new(derived_key, msg.encode("utf-8"), hashlib.sha256).hexdigest()
        
        # Save to local SQLite Audit Table
        self._write_audit_log(decision_id, timestamp, patient_hash, peptide, hla_allele, gfr, protocol, signature)
        
        return {
            "decision_id": decision_id,
            "timestamp": timestamp,
            "patient_hash": patient_hash,
            "treatment_protocol": protocol,
            "cryptographic_attestation_signature": signature,
            "_simulation_disclaimer": (
                "RESEARCH & SIMULATION ONLY. All outputs are synthetic and do NOT constitute "
                "medical advice, clinical diagnosis, or treatment recommendations. Not approved "
                "for clinical use. Requires licensed medical professional review before any "
                "real-world application. — XORAS Systems LLC"
            )
        }

    def _write_audit_log(self, decision_id, timestamp, patient_hash, peptide, hla_allele, gfr, protocol, signature):
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO clinical_audit_trail (decision_id, timestamp, patient_hash, peptide, hla_allele, gfr_score, treatment_protocol, signature)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?);
            """, (decision_id, timestamp, patient_hash, peptide, hla_allele, gfr, json.dumps(protocol), signature))
            conn.commit()
            conn.close()
        except Exception as e:
            print(f"[-] Failed to write to clinical audit trail: {e}")

    def query_audit_trail(self, decision_id: str) -> dict:
        """Queries the local SQLite database and validates the cryptographic signature to check for tampering."""
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM clinical_audit_trail WHERE decision_id = ?;", (decision_id,))
            row = cursor.fetchone()
            conn.close()
            
            if not row:
                return {"status": "error", "message": "Decision ID not found in audit trail."}
                
            decision_id, timestamp, patient_hash, peptide, hla_allele, gfr, protocol_json, signature = row
            protocol = json.loads(protocol_json)
            
            # Recalculate signature to verify integrity
            msg = f"{decision_id}:{timestamp}:{patient_hash}:{peptide}:{hla_allele}:{gfr}:{protocol_json}"
            salt = self._get_keychain_salt()
            derived_key = hashlib.sha256(self.secret_key + salt.encode("utf-8")).digest()
            calculated_sig = hmac.new(derived_key, msg.encode("utf-8"), hashlib.sha256).hexdigest()
            
            integrity_nominal = hmac.compare_digest(signature, calculated_sig)
            
            return {
                "decision_id": decision_id,
                "timestamp": timestamp,
                "patient_hash": patient_hash,
                "protocol": protocol,
                "integrity_check_passed": integrity_nominal,
                "verdict": "SECURE (Signature Match)" if integrity_nominal else "🔴 WARNING: DATABASE RECORD TAMPERED OR CORRUPTED!"
            }
        except Exception as e:
            return {"status": "error", "message": str(e)}

# --- SELF-TEST RUN ---
if __name__ == "__main__":
    cdp = XorasUSCDP()
    print("[*] Running local USCDP clinical pipeline evaluation...")
    res = cdp.execute_pipeline(
        patient_id="PT-56321",
        peptide="ALYVDSLFFL",
        hla_allele="HLA-A*02:01",
        gfr=45.5, # Low GFR triggers dynamic shielding
        serum_creatinine=1.4, # Elevated creatinine triggers lead-time extensions
        weight_kg=72.5,
        age=61.0
    )
    print(json.dumps(res, indent=2))
    
    print("\n[*] Validating Cryptographic Audit Trail integrity check...")
    audit_res = cdp.query_audit_trail(res["decision_id"])
    print(json.dumps(audit_res, indent=2))
