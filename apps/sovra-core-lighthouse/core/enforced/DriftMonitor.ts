import fs from 'fs';
import path from 'path';

/**
 * XORAS_V2 DRIFT MONITOR (Enforced Layer)
 * ─────────────────────────────────────────────────────────────
 * Objective: Programmatic detection of unverified symbolic drift.
 * Rule: Only validated abstractions are permitted in production logic.
 */

const PRODUCTION_PATHS = ['src', 'xoras', 'lib'];
const SANDBOX_PATH = 'sandbox/exploratory';

// Identifiers that MUST remain in the Sandbox until validated.
const BLOCKED_SYMBOLS = [
  'EXASCALE',
  'SOVEREIGN_HIVE',
  'POST_REALITY_AESTHETICS',
  'INFINITE_VANGUARD_ENGINE'
];

interface DriftReport {
  path: string;
  symbol: string;
  line: number;
}

export function auditDrift(): DriftReport[] {
  const reports: DriftReport[] = [];

  PRODUCTION_PATHS.forEach(dir => {
    const fullPath = path.resolve(process.cwd(), dir);
    if (!fs.existsSync(fullPath)) return;

    scanDirectory(fullPath, reports);
  });

  return reports;
}

function scanDirectory(dir: string, reports: DriftReport[]) {
  const files = fs.readdirSync(dir);

  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);

    if (stat.isDirectory()) {
      scanDirectory(filePath, reports);
    } else if (file.endsWith('.ts') || file.endsWith('.tsx') || file.endsWith('.js')) {
      const content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split('\n');

      lines.forEach((line, index) => {
        BLOCKED_SYMBOLS.forEach(symbol => {
          if (line.includes(symbol)) {
            reports.push({
              path: filePath,
              symbol,
              line: index + 1
            });
          }
        });
      });
    }
  }
}

// ── EXECUTION ───────────────────────────────────────────────────
const drift = auditDrift();

if (drift.length > 0) {
  console.error('\x1b[31m[AUDIT_FAILED]: Non-standard symbols found in production code.\x1b[0m');
  console.table(drift);
  process.exit(1);
} else {
  console.log('\x1b[32m[AUDIT_PASSED]: Production code is clean and standardized.\x1b[0m');
  process.exit(0);
}
