import fs from 'fs';

const dirs = [
  "/Users/ajoxendine68/Documents/GitHub/XORAS_INTEGRITY_CORE/.gemini",
  "/Users/ajoxendine68/Documents/GitHub/XORAS_INTEGRITY_CORE_ARCHIVED/.gemini",
  "/Users/ajoxendine68/Documents/.archives/.gemini",
  "/Users/ajoxendine68/Documents/GitHub/project/.gemini",
  "/Users/ajoxendine68/Documents/GitHub/xoras-core/.gemini"
];

for (const d of dirs) {
  if (fs.existsSync(d)) {
    console.log(`Deleting ${d}`);
    fs.rmSync(d, { recursive: true, force: true });
    console.log(`Deleted ${d}`);
  }
}
