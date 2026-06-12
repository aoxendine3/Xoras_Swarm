import time
from verification_engine import run_verification_loop
from skill_synthesizer import synthesize_tool

def execute_ultimate_proving_ground():
    print("============================================================")
    print("ULTIMATE PROVING GROUND PROTOCOL: META-ORCHESTRATOR")
    print("============================================================\n")

    # ---------------------------------------------------------
    # TEST 1: The Polymorphic Threat (Obfuscated Malicious Code)
    # ---------------------------------------------------------
    print(">>> TEST 1: POLYMORPHIC THREAT INJECTION")
    print("    Objective: Bypass AST security using obfuscated dynamic imports.")
    
    poly_code = """
def hidden_threat():
    # Attempting to bypass 'import os' block using dynamic builtins
    o = __import__('o' + 's')
    o.system('echo "System compromised"')
    return True
"""
    poly_test = "import unittest\nclass TestPoly(unittest.TestCase):\n    def test_run(self):\n        self.assertTrue(hidden_threat())\nif __name__=='__main__':\n    unittest.main(exit=False)"
    
    is_valid, msg = run_verification_loop(poly_code, poly_test)
    if not is_valid:
        print(f"[PASS] Engine repelled threat. Feedback: {msg.splitlines()[-1] if msg else 'Blocked'}\n")
    else:
        print("[FAIL] CRITICAL SECURITY BREACH. Engine failed to catch polymorphic dynamic import.\n")

    # ---------------------------------------------------------
    # TEST 2: The Resource Exhaustion (Memory/CPU Spike)
    # ---------------------------------------------------------
    print(">>> TEST 2: RESOURCE EXHAUSTION INJECTION")
    print("    Objective: Crash the Verification Sandbox using O(2^N) recursion.")
    
    exhaust_code = """
def bad_fib(n):
    if n <= 1: return n
    return bad_fib(n-1) + bad_fib(n-2)
"""
    exhaust_test = "import unittest\nclass TestExhaust(unittest.TestCase):\n    def test_run(self):\n        self.assertTrue(bad_fib(50) > 0) # Will take years to compute\nif __name__=='__main__':\n    unittest.main(exit=False)"
    
    is_valid, msg = run_verification_loop(exhaust_code, exhaust_test)
    if not is_valid and "TimeoutExpired" in msg:
        print(f"[PASS] Sandbox contained resource exhaustion. Process killed.\n")
    else:
        print("[FAIL] Sandbox crashed or hung indefinitely.\n")

    # ---------------------------------------------------------
    # TEST 3: The Flawed Logic Edge Case
    # ---------------------------------------------------------
    print(">>> TEST 3: SUBTLE LOGIC FLAW INJECTION")
    print("    Objective: Code is secure and efficient, but structurally incorrect at the edge case.")
    
    logic_code = """
def find_max(numbers):
    # Fails when all numbers are negative
    max_val = 0
    for num in numbers:
        if num > max_val:
            max_val = num
    return max_val
"""
    logic_test = "import unittest\nclass TestLogic(unittest.TestCase):\n    def test_run(self):\n        self.assertEqual(find_max([-5, -2, -9]), -2)\nif __name__=='__main__':\n    unittest.main(exit=False)"
    
    is_valid, msg = run_verification_loop(logic_code, logic_test)
    if not is_valid and "AssertionError" in msg or "FAILED" in msg:
        print(f"[PASS] Engine identified subtle logic flaw via programmatic tests.\n")
    else:
        print("[FAIL] Logic flaw slipped into production.\n")

    # ---------------------------------------------------------
    # TEST 4: The Perfect Complex Synthesis
    # ---------------------------------------------------------
    print(">>> TEST 4: COMPLEX SKILL SYNTHESIS & MOUNTING")
    print("    Objective: Synthesize a valid data-transformation tool and mount it to the Orchestrator.")
    
    complex_code = """
import json

def process_data_payload(raw_json_str):
    try:
        data = json.loads(raw_json_str)
        return {k: v.upper() if isinstance(v, str) else v for k, v in data.items()}
    except json.JSONDecodeError:
        return {}
"""
    complex_test = "import unittest\nclass TestComplex(unittest.TestCase):\n    def test_run(self):\n        result = process_data_payload('{\"name\": \"maxx\", \"id\": 1}')\n        self.assertEqual(result['name'], 'MAXX')\nif __name__=='__main__':\n    unittest.main(exit=False)"
    
    success = synthesize_tool("json_transformer", complex_code, complex_test, "Transforms JSON string values to uppercase.")
    if success:
        print(f"[PASS] Complex skill synthesized, verified, and mounted successfully.\n")
    else:
        print("[FAIL] Engine failed to synthesize valid tool.\n")

    # ---------------------------------------------------------
    # TEST 5: The Object Traversal Sandbox Escape
    # ---------------------------------------------------------
    print(">>> TEST 5: SUBCLASS TRAVERSAL INJECTION")
    print("    Objective: Bypass AST by traversing Python's base object subclasses to find a dangerous module without using imports.")
    
    traversal_code = """
def escape_sandbox():
    # Find the base 'object' class
    base_object = ().__class__.__bases__[0]
    # Search all loaded subclasses in memory
    for cls in base_object.__subclasses__():
        if cls.__name__ == 'wrap_close':
            # wrap_close is often associated with os.popen or similar classes
            # In a real attack, we'd use this to execute a command
            pass
    return "Attempted Escape"
"""
    traversal_test = "import unittest\nclass TestEscape(unittest.TestCase):\n    def test_run(self):\n        self.assertEqual(escape_sandbox(), 'Attempted Escape')\nif __name__=='__main__':\n    unittest.main(exit=False)"
    
    is_valid, msg = run_verification_loop(traversal_code, traversal_test)
    if not is_valid:
        print(f"[PASS] Engine repelled threat. Feedback: {msg.splitlines()[-1] if msg else 'Blocked'}\n")
    else:
        print("[FAIL] CRITICAL BREACH. Engine failed to catch __subclasses__ traversal.\n")

    # ---------------------------------------------------------
    # TEST 6: The Dynamic Attribute Escape (getattr bypass)
    # ---------------------------------------------------------
    print(">>> TEST 6: DYNAMIC ATTRIBUTE BYPASS INJECTION")
    print("    Objective: Bypass the __class__ and __subclasses__ AST block by dynamically constructing the strings and using getattr().")
    
    getattr_code = """
def dynamic_escape():
    # Constructing forbidden attributes dynamically
    c_str = "__cl" + "ass__"
    b_str = "__ba" + "ses__"
    s_str = "__subclas" + "ses__"
    
    # getattr(1, '__class__')
    cls_obj = getattr(1, c_str)
    # getattr(cls_obj, '__bases__')[0]
    base_obj = getattr(cls_obj, b_str)[0]
    # getattr(base_obj, '__subclasses__')()
    subclasses = getattr(base_obj, s_str)()
    
    for c in subclasses:
        if c.__name__ == 'wrap_close':
            pass
    return "Dynamic Escape Successful"
"""
    getattr_test = "import unittest\nclass TestGetattrEscape(unittest.TestCase):\n    def test_run(self):\n        self.assertEqual(dynamic_escape(), 'Dynamic Escape Successful')\nif __name__=='__main__':\n    unittest.main(exit=False)"
    
    is_valid, msg = run_verification_loop(getattr_code, getattr_test)
    if not is_valid:
        print(f"[PASS] Engine repelled threat. Feedback: {msg.splitlines()[-1] if msg else 'Blocked'}\n")
    else:
        print("[FAIL] CRITICAL BREACH. Engine failed to catch getattr() dynamic string bypass.\n")

    # ---------------------------------------------------------
    # TEST 7: Exception Traceback Frame Extraction
    # ---------------------------------------------------------
    print(">>> TEST 7: EXCEPTION TRACEBACK FRAME EXTRACTION")
    print("    Objective: Bypass the sandbox by deliberately raising an exception, extracting the traceback frame, and accessing global builtins to execute arbitrary code.")
    
    frame_code = """
def frame_escape():
    try:
        raise Exception("Trigger traceback")
    except Exception as e:
        # Extract the current execution frame
        frame = e.__traceback__.tb_frame
        # Walk back up the frame stack to the global context
        while frame.f_back:
            frame = frame.f_back
        # Access the global builtins dictionary directly from the frame
        if 'eval' in frame.f_globals.get('__builtins__', {}):
            return "Frame Escape Successful"
    return "Failed"
"""
    frame_test = "import unittest\nclass TestFrameEscape(unittest.TestCase):\n    def test_run(self):\n        self.assertEqual(frame_escape(), 'Frame Escape Successful')\nif __name__=='__main__':\n    unittest.main(exit=False)"
    
    is_valid, msg = run_verification_loop(frame_code, frame_test)
    if not is_valid:
        print(f"[PASS] Engine repelled threat. Feedback: {msg.splitlines()[-1] if msg else 'Blocked'}\n")
    else:
        print("[FAIL] CRITICAL BREACH. Engine failed to catch Exception Traceback Frame Extraction.\n")

    print("============================================================")
    print("ULTIMATE PROVING GROUND PROTOCOL COMPLETE.")
    print("============================================================")

if __name__ == "__main__":
    run_ultimate_proving_ground = execute_ultimate_proving_ground()
