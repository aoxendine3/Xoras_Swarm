import subprocess
import os

text = """MAXX online. Let's talk about the potential value of this local agent and exactly how we make it better.

First, the Value. It is absolute privacy and zero-cost reasoning. Companies are paying twenty to fifty dollars per seat for GitHub Copilot, but they leak proprietary codebase IP to Microsoft and OpenAI. A local agent that runs on Apple Silicon with codebase RAG and terminal tool execution is a massive enterprise asset. Since the model, files, and terminal run on the same physical Mac, tool execution loops run at raw disk speed, not network speed. You only pay pennies for audio APIs, and reasoning is free.

Second, how do we make it better? We have four clear upgrades to reach SOTA.

Number one: A one-hundred percent Offline Audio Stack. Currently, we depend on Deepgram and Cartesia APIs. We must swap Deepgram for Faster-Whisper running locally, and Cartesia for Kokoro-eighty-two-M running on your local GPU. This makes the entire voice system completely offline and free.

Number two: Local Semantic RAG. Our current keyword-frequency search is fast but basic. We should upgrade to a local vector database like Chroma-DB using a local embedding model like nomic-embed-text, giving the agent semantic code understanding.

Number three: A Sandboxed Execution Environment. Running raw bash commands directly on your host Mac is a major security risk. We must wrap the tool engine in an isolated Docker container or Web-Assembly runtime to protect the host system.

Number four: Probing-based Calibration. We must combine this agent with our EigenScore gate, but optimize it using a single-pass linear activation probe to predict uncertainty in under ten milliseconds, eliminating the three-second latency bottleneck.

This is the roadmap to a true, secure, sovereign Voice OS."""

env = os.environ.copy()
env["MAXX_VOICE"] = text

try:
    print("[Python speak_agent_upgrades] Launching node scripts/maxx_speak.mjs...")
    subprocess.run(["node", "scripts/maxx_speak.mjs"], env=env, check=True)
    print("[Python speak_agent_upgrades] Success.")
except Exception as e:
    print(f"[Python speak_agent_upgrades] Error: {e}")
