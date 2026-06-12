import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// Compute SHA-256 hash of a string
export function sha256(content) {
    return crypto.createHash('sha256').update(content).digest('hex');
}

// JS AST validation using acorn & acorn-walk
export function validateJSCode(code, allowedModules = ['fs', 'path', 'crypto', 'url', 'module']) {
    let ast;
    try {
        ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
    } catch (e) {
        // Fallback to script mode if module parsing fails
        try {
            ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
        } catch (err) {
            throw new Error(`JS Syntax Error: ${err.message}`);
        }
    }

    const forbiddenCalls = ['eval', 'Function'];
    const forbiddenModules = ['child_process', 'worker_threads', 'cluster', 'net', 'dgram', 'http', 'https', 'dns', 'tls'];

    walk.simple(ast, {
        CallExpression(node) {
            // Check eval/Function call
            if (node.callee.type === 'Identifier' && forbiddenCalls.includes(node.callee.name)) {
                throw new Error(`Blocked forbidden call expression: ${node.callee.name}`);
            }
            if (node.callee.type === 'MemberExpression') {
                // Check process.exit or process.kill
                if (node.callee.object.type === 'Identifier' && node.callee.object.name === 'process') {
                    if (node.callee.property.type === 'Identifier' && ['exit', 'kill'].includes(node.callee.property.name)) {
                        throw new Error(`Blocked process level termination call: process.${node.callee.property.name}`);
                    }
                }
            }
            // Check require(...)
            if (node.callee.type === 'Identifier' && node.callee.name === 'require') {
                if (node.arguments.length > 0) {
                    if (node.arguments[0].type !== 'Literal') {
                        throw new Error(`Blocked dynamic require expression: require argument must be a string literal`);
                    }
                    const mod = node.arguments[0].value;
                    if (forbiddenModules.includes(mod) || !allowedModules.includes(mod)) {
                        throw new Error(`Blocked forbidden require module: ${mod}`);
                    }
                }
            }
        },
        ImportDeclaration(node) {
            // Check static import
            if (node.source && node.source.type === 'Literal') {
                const mod = node.source.value;
                if (forbiddenModules.includes(mod) || !allowedModules.includes(mod)) {
                    throw new Error(`Blocked forbidden import module: ${mod}`);
                }
            }
        },
        ImportExpression(node) {
            // Check dynamic import()
            throw new Error('Blocked dynamic import expression');
        }
    });
}

// Python AST validation executing standard python3 ast library in a subprocess
export function validatePythonCode(code, allowedModules = ['math', 'json', 'time', 'datetime', 'collections', 'pathlib', 'typing', 'asyncio', 'motor', 'pymongo', 'pydantic']) {
    const pythonScript = `
import ast
import sys

code = sys.stdin.read()

class SecurityVisitor(ast.NodeVisitor):
    def __init__(self):
        self.allowed_modules = ${JSON.stringify(allowedModules)}
        self.forbidden_names = ['eval', 'exec', '__import__', 'compile', 'globals', 'locals']

    def visit_Import(self, node):
        for alias in node.names:
            base = alias.name.split('.')[0]
            if base not in self.allowed_modules:
                raise Exception(f"Blocked forbidden import module: {alias.name}")
        self.generic_visit(node)

    def visit_ImportFrom(self, node):
        if node.module:
            base = node.module.split('.')[0]
            if base not in self.allowed_modules:
                raise Exception(f"Blocked forbidden import module: {node.module}")
        self.generic_visit(node)

    def visit_Call(self, node):
        if isinstance(node.func, ast.Name):
            if node.func.id in self.forbidden_names:
                raise Exception(f"Blocked forbidden call: {node.func.id}")
        elif isinstance(node.func, ast.Attribute):
            if node.func.attr in self.forbidden_names:
                raise Exception(f"Blocked forbidden attribute call: {node.func.attr}")
        self.generic_visit(node)

    def visit_Name(self, node):
        if node.id in self.forbidden_names:
            raise Exception(f"Blocked forbidden variable access: {node.id}")
        self.generic_visit(node)

try:
    tree = ast.parse(code)
    visitor = SecurityVisitor()
    visitor.visit(tree)
    print("OK")
except Exception as e:
    print(f"ERROR: {e}")
    sys.exit(1)
`;

    try {
        const result = execFileSync('python3', ['-c', pythonScript], {
            input: code,
            env: { ...process.env },
            encoding: 'utf8',
            stdio: ['pipe', 'pipe', 'ignore']
        });
        if (!result.trim().startsWith('OK')) {
            throw new Error(result.trim().replace('ERROR: ', ''));
        }
    } catch (err) {
        throw new Error(err.message || 'Python AST scan failed');
    }
}

// Generate Merkle Tree root for a set of files in directory
export function generateMerkleRoot(watchDir, exclusions = []) {
    const files = [];

    function walkDir(dir) {
        if (!fs.existsSync(dir)) return;
        const list = fs.readdirSync(dir);
        list.forEach(file => {
            const fullPath = path.join(dir, file);
            const relativePath = path.relative(watchDir, fullPath);

            if (exclusions.some(ex => relativePath.includes(ex) || file.startsWith(ex))) {
                return;
            }

            const stat = fs.statSync(fullPath);
            if (stat.isDirectory()) {
                walkDir(fullPath);
            } else {
                try {
                    const content = fs.readFileSync(fullPath, 'utf8');
                    const fileHash = sha256(content);
                    files.push({ path: relativePath, hash: fileHash });
                } catch (e) {
                    // Ignore unreadable files
                }
            }
        });
    }

    walkDir(watchDir);

    // Sort files deterministically by relative path
    files.sort((a, b) => a.path.localeCompare(b.path));

    if (files.length === 0) {
        return sha256('');
    }

    // Leaf nodes are hashes of path + content-hash
    let level = files.map(f => sha256(`${f.path}:${f.hash}`));

    while (level.length > 1) {
        const nextLevel = [];
        for (let i = 0; i < level.length; i += 2) {
            if (i + 1 < level.length) {
                nextLevel.push(sha256(level[i] + level[i + 1]));
            } else {
                // Duplicate single node to pair it
                nextLevel.push(sha256(level[i] + level[i]));
            }
        }
        level = nextLevel;
    }

    return level[0];
}
