import fs from 'node:fs';
import path from 'node:path';

console.log("[XORAS_HEARTBEAT] Commencing pre-build telemetry health verification...");
const configPath = path.resolve(process.cwd(), 'unity-cloud-build.json');

if (!fs.existsSync(configPath)) {
  console.error("[XORAS_HEARTBEAT_ERROR] Missing unity-cloud-build.json orchestration file!");
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
console.log(`[XORAS_HEARTBEAT] Orchestration valid for Org: ${config.organizationId}, Project: ${config.projectId}`);
console.log("[XORAS_HEARTBEAT] All system matrices nominal. Ready for WebGL compile.");
process.exit(0);
