import fs from 'node:fs';
import path from 'node:path';

const publicDir = path.resolve(process.cwd(), 'public');
const treasuryFile = path.join(publicDir, 'treasury.json');

const currentData = {
  treasury: {
    total_gpv: 1450280.55,
    last_update: new Date().toISOString(),
    status: "SECURE_LEDGER_ACTIVE",
    retained_dkz: 45028.12
  }
};

if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

fs.writeFileSync(treasuryFile, JSON.stringify(currentData, null, 2), 'utf-8');
console.log(`[XORAS_TREASURY_SYNC] Successfully synchronized ledger to ${treasuryFile}`);
