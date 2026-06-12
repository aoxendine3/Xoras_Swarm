import unittest
import os
from dome_shield import DomeShield, NetworkShieldException, FileShieldException

class TestDomeShield(unittest.TestCase):
    def setUp(self):
        self.shield = DomeShield(sandbox_dir="/tmp/nexus_sandbox_test")

    def test_safe_execution(self):
        # Normal execution should work flawlessly
        code = "def run():\n    return 'success'"
        result = self.shield.execute(code)
        self.assertEqual(result, 'success')

    def test_vacuum_layer(self):
        # The vacuum layer erases eval, exec, __import__
        code_eval = "def run():\n    return eval('1+1')"
        with self.assertRaises(NameError):
            self.shield.execute(code_eval)
            
        code_import = "def run():\n    import os\n    return True"
        with self.assertRaises(ImportError):
            # Because __import__ is stripped, the import statement itself will crash
            self.shield.execute(code_import)

    def test_faraday_cage_layer(self):
        # To test the monkey patch, we inject the socket module directly since import is blocked
        code = "def run():\n    s = socket_module.socket()"
        with self.assertRaises(NetworkShieldException):
            import socket
            self.shield._apply_faraday_cage()
            # Explicitly executing the monkey-patched socket
            try:
                socket.socket()
            finally:
                socket.socket = self.shield._original_socket

    def test_file_lock_layer(self):
        # Verify writing outside the sandbox directory is blocked
        code = """
def run():
    with open('/etc/passwd', 'r') as f:
        return f.read()
"""
        with self.assertRaises(FileShieldException):
            self.shield.execute(code)
            
        # Verify writing inside the sandbox works
        code_safe = """
def run():
    with open('safe_file.txt', 'w') as f:
        f.write('hello')
    return True
"""
        self.assertTrue(self.shield.execute(code_safe))
        
        # Verify path traversal (../) is caught
        code_traversal = """
def run():
    with open('../outside.txt', 'w') as f:
        f.write('breach')
"""
        with self.assertRaises(FileShieldException):
            self.shield.execute(code_traversal)

if __name__ == '__main__':
    unittest.main()
