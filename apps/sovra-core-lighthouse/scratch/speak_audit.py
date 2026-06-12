import subprocess
import os

text = """MAXX online. Let's break down where we stand compared to the absolute State of the Art, or SOTA, on a 1-to-10 scale.

First, Self-Healing Code. XORAS scores a 2 out of 10. We only restore file backups from a mirror when hashes mismatch. SOTA is a 9 out of 10, represented by frameworks like TraceCoder. SOTA doesn't just restore files; it runs code in sandboxes, captures trace output, localizes bugs, and writes patches to fix its own runtime logic on the fly. SOTA is far better here.

Second, the EigenScore Epistemic Gate. XORAS scores an 8.5 out of 10. SOTA is a 9 out of 10. Our math is based on the ICLR 2024 INSIDE paper, capturing internal transformer activations to catch hallucinations. Most commercial systems score a 1 because they have no gate at all. SOTA is only slightly better because they optimize the computational cost; our gate requires 3 to 5 local forward passes, which swaps memory on your Mac.

Third, Outbound CRM and Time-zone Staggering. XORAS scores a 3 out of 10. SOTA is an 8 out of 10. We use static PM2 staggering and simple timezone math. SOTA systems like Salesforge or Agentforce dynamically track CRM events, geolocate companies, and adjust sending windows based on real-time inbox reputation and engagement.

Finally, Voice Presentation. XORAS is a 2 out of 10 for conversation, though a 9 for narrations. SOTA is a 9 out of 10, represented by Cartesia and Vapi. We use file-based rendering and afplay, which has a 2-second delay and no interruption support. SOTA streams audio bidirectionally over WebSockets with under 100-millisecond latency and supports dynamic barge-in.

In summary, our Epistemic Gate is top-tier, but our self-healing, staggering, and voice systems are basic compared to SOTA."""

env = os.environ.copy()
env["MAXX_VOICE"] = text

try:
    print("[Python speak_audit] Launching node scripts/maxx_speak.mjs...")
    subprocess.run(["node", "scripts/maxx_speak.mjs"], env=env, check=True)
    print("[Python speak_audit] Success.")
except Exception as e:
    print(f"[Python speak_audit] Error: {e}")
