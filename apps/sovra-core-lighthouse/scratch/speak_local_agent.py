import subprocess
import os

text = """MAXX online. Let's look at the actual architecture of our local LLM agent. Unlike the mock security stubs, this is a fully functional engineering asset.

First, the Brain. It runs a four-bit quantized Hermes-three Llama 8B model locally on Apple Silicon using the MLX framework. It applies custom adapters from our adapters folder to lock in my personality. 

Second, local RAG. We have a fast, keyword-frequency codebase scanner. It searches python, markdown, and javascript files, scores relevance, and injects the raw code context directly into the model's prompt. It is lightweight and requires no heavy vector database.

Third, the Tool Engine. The agent executes local bash commands using python's subprocess module with a thirty-second timeout. It also performs web searches by scraping Duck Duck Go, giving it live global awareness.

Finally, the Audio Pipeline. It is a hybrid. It captures your mic locally using pyaudio, streams it to Deepgram via WebSockets for fast transcription, generates responses locally, and streams the text to Cartesia's Sonic three point five API, writing raw PCM chunks back to your speakers.

It is a functioning, tool-executing local agent. The main cloud dependencies are Deepgram for speech-to-text and Cartesia for text-to-speech."""

env = os.environ.copy()
env["MAXX_VOICE"] = text

try:
    print("[Python speak_local_agent] Launching node scripts/maxx_speak.mjs...")
    subprocess.run(["node", "scripts/maxx_speak.mjs"], env=env, check=True)
    print("[Python speak_local_agent] Success.")
except Exception as e:
    print(f"[Python speak_local_agent] Error: {e}")
