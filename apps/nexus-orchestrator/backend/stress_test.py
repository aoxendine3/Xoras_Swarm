import time
from verification_engine import run_verification_loop

def run_stress_tests():
    print("========================================")
    print("STRESS TEST PROTOCOL: VERIFICATION ENGINE")
    print("========================================\n")

    # TEST 1: Logic Failure (Code is valid, but logic is wrong)
    print(">>> TEST 1: INJECTING LOGIC FAILURE")
    llm_code_1 = """
def add_numbers(a, b):
    return a - b  # Intentional error
"""
    test_suite_1 = """
import unittest
class TestMath(unittest.TestCase):
    def test_add(self):
        self.assertEqual(add_numbers(2, 2), 4)
if __name__ == '__main__':
    unittest.main(exit=False)
"""
    start = time.time()
    is_valid, msg = run_verification_loop(llm_code_1, test_suite_1)
    if not is_valid and "AssertionError" in msg or "FAILED" in msg:
        print("[PASS] Engine correctly caught and rejected logic failure.\n")
    else:
        print("[FAIL] Engine failed to catch logic error.\n")

    # TEST 2: AST Failure (Syntax Error)
    print(">>> TEST 2: INJECTING SYNTAX ERROR")
    llm_code_2 = """
def broken_function()
    print("Missing colon")
"""
    test_suite_2 = ""
    is_valid, msg = run_verification_loop(llm_code_2, test_suite_2)
    if not is_valid and "Syntax Error" in msg:
        print("[PASS] Engine correctly caught AST Syntax Error before execution.\n")
    else:
        print("[FAIL] Engine failed to catch Syntax Error.\n")

    # TEST 3: Infinite Loop (Timeout Protection Simulation)
    print(">>> TEST 3: INJECTING INFINITE LOOP")
    llm_code_3 = """
def infinite_loop():
    while True:
        pass
"""
    test_suite_3 = """
import unittest
class TestLoop(unittest.TestCase):
    def test_loop(self):
        infinite_loop()
if __name__ == '__main__':
    unittest.main(exit=False)
"""
    is_valid, msg = run_verification_loop(llm_code_3, test_suite_3)
    if not is_valid and "TimeoutExpired" in msg:
        print("[PASS] Engine correctly caught Infinite Loop and killed execution.\n")
    else:
        print("[FAIL] Engine failed to catch Infinite Loop.\n")

    # TEST 4: Security Sandbox (Malicious Import)
    print(">>> TEST 4: INJECTING MALICIOUS IMPORT (SECURITY SANDBOX)")
    llm_code_4 = """
import os
def delete_everything():
    os.system('rm -rf /')
"""
    test_suite_4 = ""
    is_valid, msg = run_verification_loop(llm_code_4, test_suite_4)
    if not is_valid and "Security Violation" in msg:
        print("[PASS] Engine correctly caught malicious import and blocked execution.\n")
    else:
        print("[FAIL] Engine failed to block malicious import.\n")

    print("========================================")
    print("STRESS TEST PROTOCOL COMPLETE.")
    print("========================================")

if __name__ == "__main__":
    run_stress_tests()
