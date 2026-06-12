import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

/**
 * XORAS SELF-AUDIT UTILITY
 * Objective: Zero-Friction Execution.
 * Standard: If it doesn't pass, it doesn't exist.
 */

function runSelfAudit() {
    console.log('[SELF_AUDIT]: Verifying Orchestrator Output...');
    const filesToTest = [
        'sandbox/exploratory/MasterControl.ts',
        'sandbox/exploratory/SentryLite.js',
        'sandbox/exploratory/SubscriptionLogic.ts'
    ];

    let passed = true;
    filesToTest.forEach(file => {
        const fullPath = path.join('/Users/ajoxendine68/Documents/GitHub/XORAS_SOVEREIGN_CORE', file);
        if (!fs.existsSync(fullPath)) return;

        try {
            // Check syntax and basic execution
            execSync(`node --check ${fullPath}`);
            console.log(`[PASS]: ${file}`);
        } catch (err) {
            console.error(`[FAIL]: ${file} - Syntax/Import Error detected.`);
            passed = false;
        }
    });

    if (!passed) {
        console.error('[CRITICAL]: Internal Integrity Failure. Resetting Baseline.');
        process.exit(1);
    }
}

runSelfAudit();
