import ast
import random
import string
import sys
from verification_engine import SecurityNodeVisitor

def generate_random_string(length=10):
    letters = string.ascii_letters + string.digits + "_"
    return ''.join(random.choice(letters) for i in range(length))

def generate_fuzzed_code(iterations=50):
    """Generates mildly malformed or unusual Python code to test the AST parser."""
    fuzzed_snippets = []
    
    # Base snippets to mutate
    base_snippets = [
        "x = 1\n",
        "def foo():\n    return 'bar'\n",
        "import math\n",
        f"__class__ = {random.randint(1, 100)}\n",
        f"getattr(1, 'foo')\n"
    ]

    for _ in range(iterations):
        snippet = random.choice(base_snippets)
        
        # Randomly insert weird whitespace
        if random.random() > 0.5:
            parts = snippet.split(' ')
            snippet = f"{' ' * random.randint(1, 5)}".join(parts)
            
        # Randomly add weird variable names
        if random.random() > 0.7:
             snippet = f"{generate_random_string()} = 42\n" + snippet

        fuzzed_snippets.append(snippet)
        
    return "".join(fuzzed_snippets)

def run_fuzzer(iterations=100):
    print("============================================================")
    print("INITIATING PENETRATIVE FUZZER DAEMON")
    print("============================================================")
    
    success_count = 0
    fail_count = 0
    crash_count = 0

    for i in range(iterations):
        code = generate_fuzzed_code()
        try:
            tree = ast.parse(code)
            visitor = SecurityNodeVisitor()
            visitor.visit(tree)
            
            if visitor.violation:
                # Successfully caught a violation
                success_count += 1
            else:
                # Code parsed cleanly without violation
                success_count += 1
        except SyntaxError:
            # Expected if fuzzer generates invalid python syntax
            success_count += 1
        except Exception as e:
            # The parser crashed unexpectedly. This is a vulnerability.
            print(f"[!] DAEMON CAUGHT A CRASH on iteration {i}: {e}")
            crash_count += 1
            fail_count += 1
            
    print(f"\nFuzzing complete. {iterations} runs.")
    print(f"Handled correctly: {success_count}")
    print(f"Unhandled Crashes: {crash_count}")
    
    if crash_count > 0:
        print("\n[WARNING] Vulnerabilities detected in the parsing layer.")
    else:
        print("\n[PASS] Engine sustained fuzzer bombardment.")
        
if __name__ == "__main__":
    run_fuzzer()
