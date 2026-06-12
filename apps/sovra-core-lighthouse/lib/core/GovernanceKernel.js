import { EnvironmentManager } from './EnvironmentManager.js';
import { CONFIDENCE_LEVELS, VerificationEngine } from './RealityMatrix.js';
import { VanguardDB } from '../db/VanguardDB.js';

/**
 * GovernanceKernel (v0.4.0)
 * Mandate: Enforce Hard Invariants and Constitutional Boundaries.
 * Prevents non-compliant actions at the kernel level before they hit the persistence layer.
 */
export class GovernanceKernel {
    
    /**
     * validateMutation: Enforces INV-001, INV-002, and INV-003.
     */
    static async validateMutation(agentName, action, metadata = {}) {
        const envClass = EnvironmentManager.getClass();
        const confidence = metadata.verification?.confidence || 0.0;

        // INV-001 & INV-002: Class-based Mutation Blocking
        if (envClass === 'CLASS_I_LAB' || envClass === 'DEVELOPMENT_SANDBOX') {
            await this.raiseViolation('INV-001', `Mutation attempt blocked in LAB class.`, agentName, metadata);
            return { authorized: false, reason: 'INV-001: LAB_MUTATION_BLOCKED' };
        }

        if (envClass === 'CLASS_II_SHADOW') {
            await this.raiseViolation('INV-002', `Mutation attempt blocked in SHADOW class.`, agentName, metadata);
            return { authorized: false, reason: 'INV-002: SHADOW_READ_ONLY_VIOLATION' };
        }

        // INV-003: Confidence Gate for Financial Mutation
        if (action.includes('REVENUE') || action.includes('TREASURY')) {
            if (!VerificationEngine.isActionAuthorized(confidence, 'CONTROLLED_EXECUTION')) {
                await this.raiseViolation('INV-003', `Financial mutation denied: Confidence ${confidence} < 0.99`, agentName, metadata);
                return { authorized: false, reason: 'INV-003: INSUFFICIENT_CONFIDENCE' };
            }
        }

        return { authorized: true };
    }

    /**
     * raiseViolation: Records a breach attempt in the Forensic Incident Ledger.
     */
    static async raiseViolation(invariantId, description, agentName, metadata) {
        console.error(`[GovernanceKernel] VIOLATION: ${invariantId} - ${description}`);
        await VanguardDB.logIncident('INVARIANT_VIOLATION', 'CRITICAL', `${invariantId}: ${description}`, agentName, metadata);
    }
}
