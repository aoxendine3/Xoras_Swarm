// sandbox/prepare_fortress.js
const fs = require('fs');
const path = require('path');

const srcPath = path.resolve(__dirname, '../src/lib/security/Fortress.ts');
const destPath = path.resolve(__dirname, 'Fortress.ts');

console.log(`Reading from ${srcPath}...`);
let content = fs.readFileSync(srcPath, 'utf-8');

// We remove the duplicate export block at the bottom to make it esbuild/tsx compliant.
// The export block starts with "export {" and ends with "};" at the end of the file.
const exportBlockRegex = /export\s*\{\s*generateFortressLock[\s\S]*?\};\s*$/;
if (exportBlockRegex.test(content)) {
  console.log('Duplicate export block found. Removing...');
  content = content.replace(exportBlockRegex, '');
} else {
  console.warn('Duplicate export block not found via regex.');
}

fs.writeFileSync(destPath, content, 'utf-8');
console.log(`Successfully prepared clean Fortress file at ${destPath}`);
