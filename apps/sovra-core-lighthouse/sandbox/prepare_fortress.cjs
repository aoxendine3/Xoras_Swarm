// sandbox/prepare_fortress.cjs
const fs = require('fs');
const path = require('path');

const srcPath = path.resolve(__dirname, '../src/lib/security/Fortress.ts');
const destPath = path.resolve(__dirname, 'Fortress.ts');

console.log(`Reading from ${srcPath}...`);
let content = fs.readFileSync(srcPath, 'utf-8');

// 1. Rewrite internal relative imports to point back to src
content = content.replace(
  /from\s+['"]\.\/ratelimit['"]/g,
  "from '../src/lib/security/ratelimit'"
);

// 2. Remove the duplicate export block at the bottom to make it esbuild/tsx compliant.
const exportBlockRegex = /export\s*\{\s*generateFortressLock[\s\S]*?\};\s*$/;
if (exportBlockRegex.test(content)) {
  console.log('Duplicate export block found. Removing...');
  content = content.replace(exportBlockRegex, '');
} else {
  console.warn('Duplicate export block not found via regex.');
}

fs.writeFileSync(destPath, content, 'utf-8');
console.log(`Successfully prepared clean Fortress file at ${destPath}`);
