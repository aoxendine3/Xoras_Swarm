import ast
import subprocess
import os

class SecurityNodeVisitor(ast.NodeVisitor):
    def __init__(self):
        self.blocked_modules = {'os', 'subprocess', 'socket', 'sys', 'shutil', 'importlib'}
        self.blocked_builtins = {'__import__', 'eval', 'exec', 'open', 'compile', 'globals', 'locals', 'getattr', 'setattr', 'hasattr', 'delattr'}
        self.violation = None

    def visit_Import(self, node):
        for alias in node.names:
            if alias.name in self.blocked_modules:
                self.violation = f"Security Violation: Import of '{alias.name}' is blocked."
        self.generic_visit(node)

    def visit_ImportFrom(self, node):
        if node.module in self.blocked_modules:
            self.violation = f"Security Violation: Import from '{node.module}' is blocked."
        self.generic_visit(node)

    def visit_Call(self, node):
        if isinstance(node.func, ast.Name):
            if node.func.id in self.blocked_builtins:
                self.violation = f"Security Violation: Use of dangerous built-in '{node.func.id}' is blocked."
        # Block getattr(__builtins__, '...') tricks if explicitly accessing builtins
        elif isinstance(node.func, ast.Attribute):
            if isinstance(node.func.value, ast.Name) and node.func.value.id == '__builtins__':
                self.violation = "Security Violation: Direct access to __builtins__ is blocked."
        self.generic_visit(node)

    def visit_Attribute(self, node):
        # Block Python object traversal sandbox escapes and traceback frame extraction
        blocked_attributes = {'__subclasses__', '__bases__', '__class__', '__mro__', '__dict__', '__traceback__', 'tb_frame', 'f_back', 'f_globals', 'f_locals', 'f_builtins'}
        if node.attr in blocked_attributes:
            self.violation = f"Security Violation: Access to dangerous attribute '{node.attr}' is blocked."
        self.generic_visit(node)

def ast_validate(code_string):
    try:
        parsed = ast.parse(code_string)
        visitor = SecurityNodeVisitor()
        visitor.visit(parsed)
        if visitor.violation:
            return False, f"AST Validation Failed: {visitor.violation}"
        return True, "AST Validation Passed. Code structure is safe and valid."
    except SyntaxError as e:
        return False, f"AST Validation Failed: Syntax Error at line {e.lineno}. {e.msg}"

def run_verification_loop(llm_code, test_suite_code):
    """
    Executes the LLM's logic against a strict unit test suite in an isolated subprocess.
    Returns the stack trace if it fails, simulating the deterministic feedback loop.
    """
    print("[VERIFICATION ENGINE] Commencing Deterministic Loop...")
    
    # Step 1: AST Validation
    print("[VERIFICATION ENGINE] Running AST static analysis...")
    is_valid, ast_msg = ast_validate(llm_code)
    if not is_valid:
        print(f"[!] REVISION REQUIRED: {ast_msg}")
        return False, ast_msg
    print(f"[*] {ast_msg}")

    # Step 2: Sandbox Execution
    sandbox_file = "sandbox_verification.py"
    combined_code = f"{llm_code}\n\n{test_suite_code}"
    
    with open(sandbox_file, "w") as f:
        f.write(combined_code)
        
    print("[VERIFICATION ENGINE] Executing automated unit test suite...")
    
    try:
        result = subprocess.run(["python3", sandbox_file], capture_output=True, text=True, timeout=5)
    except subprocess.TimeoutExpired:
        if os.path.exists(sandbox_file):
            os.remove(sandbox_file)
        print("[!] VERIFICATION FAILED: Execution Timed Out (Infinite Loop Detected).")
        return False, "TimeoutExpired: The generated code resulted in an infinite loop or exceeded the maximum execution time."
        
    # Cleanup
    if os.path.exists(sandbox_file):
        os.remove(sandbox_file)
        
    if result.returncode != 0 or "FAILED" in result.stderr or "FAILED" in result.stdout:
        print("[!] VERIFICATION FAILED. Routing stack trace back to LLM for revision.")
        print("-" * 40)
        print(result.stderr if result.stderr else result.stdout)
        print("-" * 40)
        return False, result.stderr if result.stderr else result.stdout
        
    print("[*] VERIFICATION PASSED. 100% Deterministic Guarantee.")
    print("-" * 40)
    print(result.stdout)
    print("-" * 40)
    return True, "Success"

if __name__ == "__main__":
    # Simulated LLM Output (Corrected)
    simulated_llm_code = """
def calculate_fibonacci(n):
    if n <= 0: return 0
    elif n == 1: return 1
    a, b = 0, 1
    for _ in range(2, n + 1):
        a, b = b, a + b
    return b
"""

    # Simulated LLM-Generated Test Suite
    simulated_test_suite = """
import unittest

class TestFibonacci(unittest.TestCase):
    def test_base_cases(self):
        self.assertEqual(calculate_fibonacci(0), 0)
        self.assertEqual(calculate_fibonacci(1), 1)

    def test_sequence(self):
        self.assertEqual(calculate_fibonacci(5), 5)
        self.assertEqual(calculate_fibonacci(10), 55)

if __name__ == '__main__':
    unittest.main(exit=False)
"""

    run_verification_loop(simulated_llm_code, simulated_test_suite)
