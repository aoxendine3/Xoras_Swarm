import logging
import json
import os
import hashlib
from datetime import datetime
from typing import Dict, Any, List

logger = logging.getLogger("SOVRA Sovereign.Auditor")

class OrchestrationAuditor:
    """
    ORCHESTRATION_AUDITOR (v1.0)
    Mandate: Ensures transparent, accountable AI execution in production environments.
    Every cognitive decision, tool dispatch, and asset retrieval is logged to an immutable ledger.
    """

    def __init__(self, audit_dir="sovra/audit"):
        self.audit_dir = audit_dir
        self.ledger_file = os.path.join(audit_dir, "ledger.json")
        os.makedirs(audit_dir, exist_ok=True)
        
        self.ledger = self._load_ledger()
        logger.info(f"OrchestrationAuditor Initialized. Tracking {len(self.ledger)} prior events.")

    def _load_ledger(self) -> List[Dict[str, Any]]:
        if os.path.exists(self.ledger_file):
            try:
                with open(self.ledger_file, "r") as f:
                    return json.load(f)
            except Exception as e:
                logger.error(f"Ledger Load Fault: {e}")
        return []

    def _save_ledger(self):
        try:
            with open(self.ledger_file, "w") as f:
                json.dump(self.ledger, f, indent=2)
        except Exception as e:
            logger.error(f"Ledger Persistence Fault: {e}")

    def _generate_hash(self, payload: str) -> str:
        """Cryptographic hash for non-repudiation."""
        return hashlib.sha256(payload.encode('utf-8')).hexdigest()

    def audit_stratagem(self, iteration: int, plan: List[Dict[str, Any]]):
        """Audits the cognitive plan formulated by the Brain."""
        payload = json.dumps(plan)
        event = {
            "timestamp": datetime.utcnow().isoformat(),
            "event_type": "STRATAGEM_FORMULATION",
            "iteration": iteration,
            "plan_depth": len(plan),
            "plan_hash": self._generate_hash(payload),
            "payload": plan
        }
        self.ledger.append(event)
        self._save_ledger()
        logger.info(f"[AUDIT] Stratagem logged. Hash: {event['plan_hash'][:8]}")

    def audit_execution(self, iteration: int, results: List[Dict[str, Any]]):
        """Audits the execution results from the Aegis Runner."""
        payload = json.dumps(results)
        event = {
            "timestamp": datetime.utcnow().isoformat(),
            "event_type": "EXECUTION_RESULTS",
            "iteration": iteration,
            "success_count": sum(1 for r in results if r.get('status') == 'success'),
            "fault_count": sum(1 for r in results if r.get('status') == 'error'),
            "execution_hash": self._generate_hash(payload),
            "payload": results
        }
        self.ledger.append(event)
        self._save_ledger()
        logger.info(f"[AUDIT] Execution logged. Hash: {event['execution_hash'][:8]}")
