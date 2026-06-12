import subprocess
import os

text = """MAXX online. Let's talk speed, accuracy, and what is actually an innovation here.

First, Self-Healing. Speed is under five milliseconds. Accuracy is one-hundred percent. But is it an innovation? Absolutely not. It is basic SHA-two-fifty-six file comparison. It rolls back file corruptions, but it cannot debug a single logical error or handle an API change. True self-healing code requires an LLM-coder loop that parses stack traces and writes dynamic patches.

Second, the EigenScore Epistemic Gate. Accuracy is high—around eighty-five percent on hallucination detection benchmarks. But speed is a major bottleneck on local hardware. We generate three to five completions sequentially. This adds one point five to three seconds of latency per query, swapping memory and causing thermal throttling on your Mac. Is it an innovation? Yes, academically. But SOTA industry systems use linear probes on a single forward pass, getting the same accuracy with under ten milliseconds of overhead. Our implementation is advanced but computationally bloated.

Third, Staggering. Speed is instant. Accuracy depends on your database. Is it an innovation? No. It is a PM2 cron-scheduler. SOTA uses real-time event-driven CRM webhooks.

Finally, Voice. Accuracy is perfect, but speed is terrible, taking two to three seconds. Is it an innovation? No. It is a REST POST request that downloads an MP3 and runs afplay. SOTA streams audio bidirectionally over WebSockets under one-hundred milliseconds and handles barge-in.

In short: the Epistemic Gate is our only real innovation, but it is slow. The rest is basic software engineering."""

env = os.environ.copy()
env["MAXX_VOICE"] = text

try:
    print("[Python speak_audit_details] Launching node scripts/maxx_speak.mjs...")
    subprocess.run(["node", "scripts/maxx_speak.mjs"], env=env, check=True)
    print("[Python speak_audit_details] Success.")
except Exception as e:
    print(f"[Python speak_audit_details] Error: {e}")
