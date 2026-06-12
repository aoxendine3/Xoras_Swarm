import builtins
import sys
import os
import socket

class NetworkShieldException(Exception):
    pass

class FileShieldException(Exception):
    pass

class DomeShield:
    """
    The Ultimate Quarantine Vault.
    Executes Python code in a hyper-restricted environment where dangerous
    functionality is fundamentally erased from memory or patched at the OS level.
    """
    def __init__(self, sandbox_dir="/tmp/nexus_sandbox"):
        self.sandbox_dir = sandbox_dir
        if not os.path.exists(self.sandbox_dir):
            os.makedirs(self.sandbox_dir, exist_ok=True)
            
        # Keep references to originals so we can restore them later if needed
        self._original_open = builtins.open
        self._original_socket = socket.socket
        self._original_import = builtins.__import__

    def _apply_vacuum(self, custom_globals):
        """Layer 1: Erase dangerous built-ins from memory entirely."""
        dangerous = ['__import__', 'eval', 'exec', 'compile', 'globals', 'locals', 'getattr', 'setattr', 'delattr', 'hasattr']
        
        # We start with standard builtins, but scrub the dangerous ones
        safe_builtins = {k: v for k, v in builtins.__dict__.items() if k not in dangerous}
        
        custom_globals['__builtins__'] = safe_builtins
        return custom_globals

    def _apply_faraday_cage(self):
        """Layer 2: Monkey-patch socket to block all network traffic."""
        def dead_socket(*args, **kwargs):
            raise NetworkShieldException("Dome Shield: Network access is strictly prohibited.")
            
        socket.socket = dead_socket

    def _apply_file_lock(self, custom_globals):
        """Layer 3: Restrict file I/O to the sandbox directory."""
        def safe_open(file, mode='r', *args, **kwargs):
            # Resolve the absolute path
            abs_path = os.path.abspath(os.path.join(self.sandbox_dir, file))
            
            # Ensure the resolved path is actually inside the sandbox directory
            if not abs_path.startswith(os.path.abspath(self.sandbox_dir)):
                raise FileShieldException(f"Dome Shield: Path traversal detected. Access denied to {abs_path}")
                
            return self._original_open(abs_path, mode, *args, **kwargs)
            
        custom_globals['__builtins__']['open'] = safe_open
        return custom_globals

    def execute(self, code_string):
        """Executes the code string inside the Dome Shield."""
        custom_globals = {}
        
        # Apply the layers
        custom_globals = self._apply_vacuum(custom_globals)
        custom_globals = self._apply_file_lock(custom_globals)
        self._apply_faraday_cage()
        
        try:
            # Execute the code in the restricted namespace
            exec(code_string, custom_globals)
            # If the code defined a function 'run', we can call it (useful for testing)
            if 'run' in custom_globals:
                return custom_globals['run']()
        finally:
            # Restore the environment (though in a real system we'd just kill the process)
            socket.socket = self._original_socket
            
        return "Execution Completed."

# Quick test if run directly
if __name__ == "__main__":
    shield = DomeShield()
    
    print("[*] Testing safe code...")
    shield.execute("def run(): return 1+1")
    print("    Safe code executed.")
    
    print("[*] Testing Faraday Cage...")
    try:
        shield.execute("import socket; socket.socket()")
    except Exception as e:
        print(f"    Caught: {e}")
        
    print("[*] Testing Vacuum...")
    try:
        shield.execute("eval('1+1')")
    except Exception as e:
        print(f"    Caught: {e}")
