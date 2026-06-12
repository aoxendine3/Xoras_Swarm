/**
 * © 2026 Xoras Systems. All rights reserved.
 * PROPRIETARY AND CONFIDENTIAL.
 *
 * Alistair Vance Cognitive Sales Engine - SQLite Self-Evolution & Rule Distillation
 */

import * as crypto from 'crypto';
import type { VanceProceduralRule, VanceEpisodicMemory } from './vance_types.ts';

export class AlistairVanceEvolution {
    private db: any;
    private integritySalt: string;

    constructor(betterSqliteInstance: any) {
        this.db = betterSqliteInstance;
        this.integritySalt = crypto.randomBytes(32).toString('hex');
    }

    /**
     * CYCLE 4: Self-Directed Episodic Audit (Evolution Cycle)
     * Scans recent transaction outcomes to compile new procedural directives.
     */
    public triggerEvolutionCycle(): { status: string; rulesDistilled: number; details: string[] } {
        const details: string[] = [];
        let rulesDistilled = 0;

        try {
            // 1. Query recently closed transaction episodes
            const episodes = this.db.prepare("SELECT * FROM episodic_logs WHERE execution_mode = 'SIMULATED' AND status IN ('CLOSED_WON', 'CLOSED_LOST')").all() as any[];
            
            if (episodes.length === 0) {
                return { status: 'NO_EPISODES', rulesDistilled: 0, details: ['No SIMULATED closed episodes found to analyze.'] };
            }

            for (const ep of episodes) {
                let parsedOutcome: any = {};
                try {
                    parsedOutcome = JSON.parse(ep.outcome);
                } catch {
                    continue; // Skip corrupted JSON outcome frames
                }

                const triggerKey = `Objection:${parsedOutcome.objection_type || 'PRICE'}`;
                
                // Formulate rule directive based on outcome quality
                let directive = '';
                if (ep.status === 'CLOSED_WON') {
                    directive = `[LEARNED_RULE] Pitch succeeded with tone ${parsedOutcome.tone || 'TECHNICAL'}. Anchor prices at $${parsedOutcome.commercial_value || 1000} floor under 50% discount incentive.`;
                } else {
                    directive = `[LEARNED_RULE] Objection caused deal loss. Pivot strategy: dynamic discount must not fall below $1000 margin gate and communication cadence must highlight immediate technical yield.`;
                }

                // 2. Check if a rule already exists for this trigger
                const existingRule = this.db.prepare('SELECT * FROM procedural_rules WHERE context_trigger = ? AND deprecated = 0').get(triggerKey) as any;

                let successWeight = 1;
                let version = 1;
                let supersedesId: number | null = null;

                if (existingRule) {
                    // Self-correct rule versioning and weights
                    successWeight = existingRule.success_weight + (ep.status === 'CLOSED_WON' ? 1 : -1);
                    version = existingRule.version + 1;
                    supersedesId = existingRule.id;

                    // Deprecate the old parent rule version
                    this.db.prepare('UPDATE procedural_rules SET deprecated = 1 WHERE id = ?').run(existingRule.id);
                }

                // Compute cryptographic signature seal for the compiled rule
                const sealSignature = this.signRule(triggerKey, directive, version);

                // 3. Write compiled rule to SQLite database
                const insertStmt = this.db.prepare(`
                    INSERT INTO procedural_rules 
                    (context_trigger, rule_directive, success_weight, version, supersedes_id, deprecated, consolidated_from) 
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                `);

                const result = insertStmt.run(
                    triggerKey,
                    directive,
                    successWeight,
                    version,
                    supersedesId,
                    0, // not deprecated
                    sealSignature // using consolidated_from to store seal signature to preserve schema
                );

                rulesDistilled++;
                details.push(`Distilled [${triggerKey}] (v${version}) from Episode #${ep.id} -> Result ID: ${result.lastInsertRowid}`);
            }

            return {
                status: 'EVOLUTION_COMPLETE',
                rulesDistilled,
                details
            };
        } catch (e: any) {
            return {
                status: 'EVOLUTION_FAILED',
                rulesDistilled: 0,
                details: [`Evolution loop exception: ${e.message}`]
            };
        }
    }

    /**
     * Generates a timing-safe HMAC-SHA256 signature for rule integrity auditing
     */
    public signRule(trigger: string, directive: string, version: number): string {
        const hmac = crypto.createHmac('sha256', this.integritySalt);
        hmac.update(`${trigger}:${directive}:${version}`);
        return hmac.digest('hex');
    }

    /**
     * Audits dynamic procedural rules against the cryptographic signature seal
     */
    public verifyRuleIntegrity(ruleId: number): boolean {
        try {
            const rule = this.db.prepare('SELECT * FROM procedural_rules WHERE id = ?').get(ruleId) as any;
            if (!rule) return false;

            const currentSignature = this.signRule(rule.context_trigger, rule.rule_directive, rule.version);
            
            // Timing-safe verification of signatures
            return crypto.timingSafeEqual(
                crypto.createHash('sha256').update(currentSignature).digest(),
                crypto.createHash('sha256').update(rule.consolidated_from || '').digest()
            );
        } catch {
            return false;
        }
    }
}
