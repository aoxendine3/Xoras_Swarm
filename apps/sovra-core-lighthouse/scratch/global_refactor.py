import os
import re

replacements = {
    r'Xoras': 'Institutional',
    r'Apex': 'Vanguard',
    r'Blitz': 'Campaign',
    r'Singularity': 'Finality',
    r'SiaVanguard': 'XORAS Vanguard',
    r'v\d+\.\d+_Ω': 'v1.0.0',
    r'XORAS_APEX': 'XORAS'
}

def refactor_file(file_path):
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            content = f.read()
        
        new_content = content
        for pattern, replacement in replacements.items():
            new_content = re.sub(pattern, replacement, new_content, flags=re.IGNORECASE)
        
        if new_content != content:
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(new_content)
            print(f"Refactored: {file_path}")
    except Exception as e:
        print(f"Skipped {file_path}: {e}")

def main():
    src_dir = 'src'
    for root, dirs, files in os.walk(src_dir):
        for file in files:
            if file.endswith(('.tsx', '.ts', '.js', '.jsx', '.css', '.md')):
                refactor_file(os.path.join(root, file))

if __name__ == "__main__":
    main()
