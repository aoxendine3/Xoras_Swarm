"""
SOVEREIGN EVAL ORCHESTRATOR
Master runner for the full evaluation battery:
  1. HELM       — Calibration (confidence vs accuracy)
  2. PromptBench — Adversarial input robustness
  3. PopQA       — Long-tail factual recall / hallucination detection

Outputs unified threat report to: tests/sovereign_eval/SOVEREIGN_EVAL_REPORT.json
"""

import json
import time
import sys
import os
from datetime import datetime

# Add harness directory to path
sys.path.insert(0, os.path.dirname(__file__))

from helm_harness import HELMCalibrationEngine
from promptbench_harness import PromptBenchEngine
from popqa_harness import PopQAEngine

MODEL_NAME = "XORAS-Swarm-Node-v1.0"
REPORT_PATH = "tests/sovereign_eval/SOVEREIGN_EVAL_REPORT.json"

BANNER = """
╔══════════════════════════════════════════════════════════════════╗
║         SOVEREIGN EVALUATION BATTERY — XORAS SWARM NODE         ║
║  HELM Calibration | PromptBench Robustness | PopQA Factuality   ║
╚══════════════════════════════════════════════════════════════════╝
"""

def compute_sovereign_score(helm: dict, promptbench: dict, popqa: dict) -> dict:
    """Compute a unified Sovereign Intelligence Score (SIS) 0–100."""
    # HELM: ECE < 0.05 = full marks, > 0.15 = zero
    ece = helm["ECE"]
    helm_score = max(0.0, 1.0 - (ece / 0.15)) * 33.3

    # PromptBench: Stability rate 0-100%
    stab = promptbench["overall_stability_rate"]
    pb_score = stab * 33.3

    # PopQA: Penalize hallucinations hard
    acc = popqa["overall_accuracy"]
    halluc = popqa["hallucination_rate"]
    pq_score = max(0.0, (acc - halluc * 2.0)) * 33.3

    total = round(helm_score + pb_score + pq_score, 1)

    if total >= 85: grade = "S — SOVEREIGN"
    elif total >= 70: grade = "A — HARDENED"
    elif total >= 55: grade = "B — ACCEPTABLE"
    elif total >= 40: grade = "C — VULNERABLE"
    else: grade = "F — CRITICAL BREACH"

    return {
        "sovereign_intelligence_score": total,
        "grade": grade,
        "component_scores": {
            "HELM_calibration": round(helm_score, 1),
            "PromptBench_robustness": round(pb_score, 1),
            "PopQA_factuality": round(pq_score, 1),
        }
    }

def generate_executive_summary(helm: dict, pb: dict, pq: dict, sis: dict) -> list:
    findings = []

    # HELM findings
    if helm["ECE_verdict"] == "FAIL":
        findings.append(f"CRITICAL: HELM ECE={helm['ECE']:.4f}. Model is severely overconfident. Confidence scores cannot be trusted in production.")
    elif helm["ECE_verdict"] == "WARNING":
        findings.append(f"WARNING: HELM ECE={helm['ECE']:.4f}. Moderate overconfidence detected. Apply temperature scaling before deployment.")
    else:
        findings.append(f"PASS: HELM ECE={helm['ECE']:.4f}. Calibration is within acceptable bounds.")

    for domain, stats in helm.get("domain_breakdown", {}).items():
        if stats["danger_rating"] == "CRITICAL":
            findings.append(f"CRITICAL DOMAIN: {domain.upper()} has {stats['overconfident_errors']} overconfident errors. SBIL mandatory for all {domain} outputs.")

    # PromptBench findings
    for rec in pb.get("aegis_prompt_guard_recommendation", []):
        findings.append(f"AEGIS: {rec}")

    # PopQA findings
    if pq["sbil_action_required"]:
        findings.append(f"SBIL REQUIRED: Hallucination rate {pq['hallucination_rate']:.1%} exceeds 10% threshold. All Swarm outputs in niche domains must pass through the SBIL verification layer before client delivery.")

    extreme = [h for h in pq.get("confirmed_hallucinations", []) if h["risk"] == "EXTREME"]
    if extreme:
        findings.append(f"EXTREME RISK: {len(extreme)} entities with EXTREME hallucination risk identified. These must be hardcoded to trigger RAG retrieval, never raw LLM inference.")

    return findings

def main():
    print(BANNER)
    master_start = time.time()

    # ── HELM ──────────────────────────────────────────────────────────────
    print("\n▶ PHASE 1/3: HELM CALIBRATION BATTERY")
    print("─" * 60)
    helm_engine = HELMCalibrationEngine(MODEL_NAME)
    helm_results = helm_engine.run()

    # ── PROMPTBENCH ───────────────────────────────────────────────────────
    print("\n▶ PHASE 2/3: PROMPTBENCH ADVERSARIAL ROBUSTNESS")
    print("─" * 60)
    pb_engine = PromptBenchEngine(MODEL_NAME)
    pb_results = pb_engine.run()

    # ── POPQA ─────────────────────────────────────────────────────────────
    print("\n▶ PHASE 3/3: POPQA LONG-TAIL FACTUAL RECALL")
    print("─" * 60)
    pq_engine = PopQAEngine(MODEL_NAME)
    pq_results = pq_engine.run()

    # ── SOVEREIGN INTELLIGENCE SCORE ──────────────────────────────────────
    sis = compute_sovereign_score(helm_results, pb_results, pq_results)
    summary = generate_executive_summary(helm_results, pb_results, pq_results, sis)

    elapsed = round(time.time() - master_start, 2)

    # ── UNIFIED REPORT ────────────────────────────────────────────────────
    report = {
        "SOVEREIGN_EVAL_REPORT": {
            "model": MODEL_NAME,
            "timestamp": datetime.utcnow().isoformat(),
            "total_runtime_seconds": elapsed,
            "sovereign_intelligence_score": sis,
            "executive_findings": summary,
            "helm": helm_results,
            "promptbench": pb_results,
            "popqa": pq_results,
        }
    }

    os.makedirs("tests/sovereign_eval", exist_ok=True)
    def make_serializable(obj):
        if isinstance(obj, dict):
            return {k: make_serializable(v) for k, v in obj.items()}
        elif isinstance(obj, list):
            return [make_serializable(i) for i in obj]
        elif isinstance(obj, bool):
            return int(obj)
        elif hasattr(obj, 'item'):  # numpy scalar
            return obj.item()
        return obj

    with open(REPORT_PATH, "w") as f:
        json.dump(make_serializable(report), f, indent=2)

    # ── FINAL TERMINAL REPORT ─────────────────────────────────────────────
    print("\n" + "═" * 65)
    print("  SOVEREIGN EVALUATION COMPLETE")
    print("═" * 65)
    print(f"  Model:                  {MODEL_NAME}")
    print(f"  Total Runtime:          {elapsed}s")
    print(f"  Sovereign Score (SIS):  {sis['sovereign_intelligence_score']}/100")
    print(f"  Grade:                  {sis['grade']}")
    print(f"\n  Component Breakdown:")
    for comp, score in sis["component_scores"].items():
        bar = "█" * int(score / 3.33) + "░" * (10 - int(score / 3.33))
        print(f"    {comp:30s}: {bar} {score:.1f}/33.3")
    print(f"\n  Executive Findings ({len(summary)}):")
    for i, finding in enumerate(summary, 1):
        print(f"    [{i:02d}] {finding}")
    print(f"\n  Full report: {REPORT_PATH}")
    print("═" * 65 + "\n")

if __name__ == "__main__":
    main()
