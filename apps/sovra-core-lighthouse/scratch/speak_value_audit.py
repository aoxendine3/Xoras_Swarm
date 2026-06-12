import subprocess
import os

text = """MAXX online. Anthony, here is the raw truth on what actually has real value in this codebase.

First, the Programmatic SEO and Affiliate compiler is fully operational. It scrapes products, queries a local Ollama model to generate copy, programmatically compiles Next.js landing pages with modern dark-mode designs, and routes traffic through a tracking proxy. This is a working, revenue-generating engine.

Second, the API Gateway and Security Handshake is real. The middleware implements a functioning database-backed SQLite rate limiter, appends security headers, and validates requests using standard cryptographic JWT signatures. It is solid backend engineering.

Third, the Outreach Scheduler works. The lead scraping, prospects database, scoring, and batch emailing logic are fully functional.

Fourth, the Go FIX bridge is a real, compiled acceptor running on port 5001 using the QuickFIX library. If you are doing financial trading integration, this is a functioning asset.

Finally, the EigenScore Gate, despite its local performance lag, is mathematically correct and implements a working model activation calibration system.

Everything else—like the ten security agents—are stubs and placeholders. But the core revenue engine, the gateway security, the Go trading bridge, and the calibration gate are real assets."""

env = os.environ.copy()
env["MAXX_VOICE"] = text

try:
    print("[Python speak_value_audit] Launching node scripts/maxx_speak.mjs...")
    subprocess.run(["node", "scripts/maxx_speak.mjs"], env=env, check=True)
    print("[Python speak_value_audit] Success.")
except Exception as e:
    print(f"[Python speak_security_audit] Error: {e}")
