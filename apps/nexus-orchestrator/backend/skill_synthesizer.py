import json
import urllib.request
import re
import os
from verification_engine import run_verification_loop

PLUGINS_DIR = "plugins"

def ensure_plugin_dir():
    if not os.path.exists(PLUGINS_DIR):
        os.makedirs(PLUGINS_DIR)
        print(f"[SYNTHESIZER] Created plugin mounting directory: {PLUGINS_DIR}/")

def fix_code_via_llm(bad_code, test_suite, error_trace):
    print("[META-ORCHESTRATOR] ⚠️ Initiating Autonomous LLM Repair Loop...")
    prompt = f"The following Python code failed its unit tests.\n\nCode:\n{bad_code}\n\nTest Suite:\n{test_suite}\n\nError Trace:\n{error_trace}\n\nRewrite the exact code to fix the logic flaw. Output ONLY the raw Python code block. Do not add markdown or explanations."
    
    req = urllib.request.Request(
        "http://localhost:11434/api/generate",
        data=json.dumps({
            "model": "dolphin-llama3:latest",
            "prompt": prompt,
            "stream": False
        }).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    
    try:
        with urllib.request.urlopen(req) as response:
            result = json.loads(response.read().decode())
            raw_response = result.get("response", "")
            
            # Rigorous Code Extraction
            match = re.search(r'```(?:python)?(.*?)```', raw_response, re.DOTALL | re.IGNORECASE)
            if match:
                new_code = match.group(1).strip()
            else:
                new_code = raw_response.strip()
                
            return new_code
    except Exception as e:
        print(f"[!] LLM API Error: {e}")
        return bad_code

def synthesize_tool(tool_name, tool_code, test_suite_code, tool_description, max_retries=3):
    """
    Takes LLM-generated tool code, passes it through the deterministic verification engine,
    and mounts it permanently into the plugins directory if it passes all tests.
    """
    print("=" * 60)
    print(f"[META-ORCHESTRATOR] Commencing Autonomous Synthesis for: {tool_name}")
    print("=" * 60)
    
    ensure_plugin_dir()
    
    # Step 1: Verification Loop
    print(f"[*] Piping '{tool_name}' logic through Deterministic Verification Engine...")
    
    current_code = tool_code
    for attempt in range(max_retries):
        print(f"[SYNTHESIS ATTEMPT {attempt + 1}/{max_retries}]")
        is_valid, msg = run_verification_loop(current_code, test_suite_code)
        
        if is_valid:
            break
            
        print(f"[!] Tool failed verification. Error:\n{msg.splitlines()[-1] if msg else 'Blocked'}")
        if attempt < max_retries - 1:
            current_code = fix_code_via_llm(current_code, test_suite_code, msg)
            print("[META-ORCHESTRATOR] Code rewritten by LLM. Re-verifying...\n")
        else:
            print("[!] Synthesis Aborted: Max repair retries exceeded.")
            return False
        
    # Step 2: Packaging & Mounting
    print(f"[*] Verification Passed. Packaging '{tool_name}' for hot-reload...")
    
    skill_dir = os.path.join(PLUGINS_DIR, tool_name)
    if not os.path.exists(skill_dir):
        os.makedirs(skill_dir)
        
    # Write Python executable
    py_path = os.path.join(skill_dir, f"{tool_name}.py")
    with open(py_path, "w") as f:
        f.write(current_code)
        
    # Write JSON schema
    schema = {
        "name": tool_name,
        "description": tool_description,
        "entrypoint": f"{tool_name}.py",
        "verified": True
    }
    schema_path = os.path.join(skill_dir, "schema.json")
    with open(schema_path, "w") as f:
        json.dump(schema, f, indent=4)
        
    print(f"[*] Tool permanently mounted to {skill_dir}/")
    print(f"[*] Meta-Orchestrator context updated. '{tool_name}' is now active.")
    print("=" * 60)
    return True

if __name__ == "__main__":
    # Simulated newly generated capability: Prime Number Checker
    new_tool_name = "prime_calculator"
    new_tool_desc = "Determines if a given integer is a prime number."
    
    new_tool_code = """
def is_prime(n):
    # Intentional flaw: always returns True for odd numbers even if not prime (e.g., 9)
    if n <= 1:
        return False
    if n == 2:
        return True
    if n % 2 == 0:
        return False
    return True
"""

    new_test_suite = """
import unittest

class TestPrimeCalculator(unittest.TestCase):
    def test_primes(self):
        self.assertTrue(is_prime(2))
        self.assertTrue(is_prime(17))
        self.assertTrue(is_prime(97))
        
    def test_non_primes(self):
        self.assertFalse(is_prime(1))
        self.assertFalse(is_prime(4))
        self.assertFalse(is_prime(9))
        self.assertFalse(is_prime(100))

if __name__ == '__main__':
    unittest.main(exit=False)
"""
    # Run the synthesis pipeline
    synthesize_tool(new_tool_name, new_tool_code, new_test_suite, new_tool_desc)
