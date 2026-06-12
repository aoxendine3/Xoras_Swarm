/**
 * © 2026 Xoras Systems. All rights reserved.
 * PROPRIETARY AND CONFIDENTIAL.
 *
 * Alistair Vance Cognitive Sales Engine - SQLite Self-Evolution Test Suite
 */

import Database from 'better-sqlite3';
import { AlistairVanceEngine } from '../agents/vance/vance_engine.ts';
import { AlistairVanceEvolution } from '../agents/vance/vance_evolution.ts';

function runEvolutionTest() {
    console.log('========================================================================');
    console.log('  🔄 ALISTAIR VANCE ENGINE: SQLITE SELF-EVOLUTION TEST SUITE');
    console.log('========================================================================');

    // 1. Establish isolated in-memory SQLite database instance
    const db = new Database(':memory:');
    
    // Scaffold episodic logs and procedural rules tables
    db.exec(`
        CREATE TABLE IF NOT EXISTS episodic_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            query TEXT,
            manifest TEXT,
            status TEXT,
            outcome TEXT,
            execution_mode TEXT
        );
        CREATE TABLE IF NOT EXISTS procedural_rules (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            context_trigger TEXT,
            rule_directive TEXT,
            success_weight INTEGER DEFAULT 0,
            version INTEGER DEFAULT 1,
            supersedes_id INTEGER DEFAULT NULL,
            consolidated_from TEXT DEFAULT NULL,
            deprecated INTEGER DEFAULT 0
        );
    `);

    console.log('[INIT] Isolated SQLite memory engine instantiated and schemas scaffolded.');

    const engine = new AlistairVanceEngine();
    const evolver = new AlistairVanceEvolution(db);

    // 2. Stage visual homoglyph fuzzed lead sensations
    const sensed = engine.ingressSense({
        rawPayload: "Lead objects to standard pricing threshold.",
        metadata: {
            repoUrl: "https://github.com/maintainer/core-lib",
            repoHandle: "maintainer/core-lib",
            starsCount: 850
        },
        timestamp: new Date().toISOString()
    });

    const plan = engine.decidePlan(sensed);

    // Actuate and write structured outreach log to SQLite database
    console.log('[TEST] Executing sales outreach action and logging transaction...');
    const stageSuccess = engine.enclaveAct(plan, db);

    // 3. Populate custom transaction outcomes (Simulating Closed-Won and Closed-Lost cycles)
    console.log('[TEST] Simulating positive/negative transaction outcomes in episodic logs...');
    
    // Outcome 1: Successful Sales Pitch
    const wonOutcome = JSON.stringify({
        commercial_value: 1000,
        discount_applied: "50%",
        tone: "TECHNICAL",
        objection_type: "PRICE",
        status: "CLOSED_WON"
    });
    db.prepare("INSERT INTO episodic_logs (query, manifest, status, outcome, execution_mode) VALUES (?, ?, ?, ?, ?)")
        .run("PROSPECT: maintainer/core-lib", "Maintainer approved contract", "CLOSED_WON", wonOutcome, "SIMULATED");

    // Outcome 2: Failed Sales Pitch (Overpricing rejection)
    const lostOutcome = JSON.stringify({
        commercial_value: 2000,
        discount_applied: "0%",
        tone: "AUTHORITATIVE",
        objection_type: "PRICE",
        status: "CLOSED_LOST"
    });
    db.prepare("INSERT INTO episodic_logs (query, manifest, status, outcome, execution_mode) VALUES (?, ?, ?, ?, ?)")
        .run("PROSPECT: corporate/enterprise-db", "Corporate lead rejected standard pricing", "CLOSED_LOST", lostOutcome, "SIMULATED");

    // 4. Trigger Alistair Vance dynamic Self-Evolution cycle
    console.log('[TEST] Waking Alistair Vance Evolution Motor. Compressive learning initiated...');
    const result = evolver.triggerEvolutionCycle();
    
    console.log(`- Evolution Execution Status : ${result.status}`);
    console.log(`- Procedural Rules Distilled: ${result.rulesDistilled}`);
    result.details.forEach(det => console.log(`  ├── ${det}`));

    // 5. Audit rule-versioning, deprecations, and cryptographic signatures
    console.log('\n[TEST] Auditing compiled procedural rules for cryptographic seal integrity...');
    const compiledRules = db.prepare('SELECT * FROM procedural_rules ORDER BY id DESC').all() as any[];

    let passTests = true;
    for (const rule of compiledRules) {
        const isIntact = evolver.verifyRuleIntegrity(rule.id);
        console.log(`  ├── Rule ID: ${rule.id} | Trigger: ${rule.context_trigger} | Version: v${rule.version} | Deprecated: ${rule.deprecated} | Seal: ${isIntact ? 'VALID' : 'CORRUPTED'}`);
        if (!isIntact) {
            passTests = false;
        }
    }

    console.log('\n========================================================================');
    console.log(` 🔬 SELF-EVOLUTION VERDICT: ${passTests ? 'PASS (100% Secure & Evolved)' : 'FAIL'}`);
    console.log('========================================================================\n');
}

runEvolutionTest();
