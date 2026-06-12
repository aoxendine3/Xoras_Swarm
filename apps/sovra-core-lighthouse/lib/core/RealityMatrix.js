/**
 * Operational Confidence Protocol (v0.4.0)
 * Mandate: Quantify the deterministic validity of all enterprise data.
 */

export const CONFIDENCE_LEVELS = {
    /** 1.0: ABSOLUTE_FINALITY - Mathematically finalized/Physically immutable (e.g. TEE seal). */
    ABSOLUTE_FINALITY: 1.0,

    /** 0.99: INSTITUTIONAL_GROUNDING - Actionable truth under bounded uncertainty. */
    INSTITUTIONAL_GROUNDING: 0.99,

    /** 0.95: CROSS_VERIFIED_CONSENSUS - Orchestration Proposal level. */
    CROSS_VERIFIED_CONSENSUS: 0.95,

    /** 0.80: HEURISTIC_STABLE - Pattern-matched state; safe for advisory. */
    HEURISTIC_STABLE: 0.80,

    /** 0.50: OBSERVATIONAL_INGRESS - Data received; unverified state. */
    OBSERVATIONAL_INGRESS: 0.50,

    /** 0.01: SYNTHETIC_LAB - Simulated data; no operational provenance. */
    SYNTHETIC_LAB: 0.01
};

/**
 * EXECUTION_BOUNDARIES: Mapping confidence levels to permissible operational actions.
 */
export const EXECUTION_BOUNDARIES = {
    [CONFIDENCE_LEVELS.ABSOLUTE_FINALITY]: 'IRREVERSIBLE_SETTLEMENT',
    [CONFIDENCE_LEVELS.INSTITUTIONAL_GROUNDING]: 'CONTROLLED_EXECUTION',
    [CONFIDENCE_LEVELS.CROSS_VERIFIED_CONSENSUS]: 'ORCHESTRATION_PROPOSAL',
    [CONFIDENCE_LEVELS.HEURISTIC_STABLE]: 'ADVISORY_SUGGESTION',
    [CONFIDENCE_LEVELS.OBSERVATIONAL_INGRESS]: 'OBSERVATION_ONLY',
    [CONFIDENCE_LEVELS.SYNTHETIC_LAB]: 'SIMULATION_ONLY'
};

export class VerificationEngine {
    /**
     * isActionAuthorized: Determines if a confidence score allows a specific operational level.
     */
    static isActionAuthorized(confidence, requiredLevel) {
        const currentLevel = EXECUTION_BOUNDARIES[confidence] || 'NONE';
        
        const hierarchy = [
            'SIMULATION_ONLY', 
            'OBSERVATION_ONLY', 
            'ADVISORY_SUGGESTION', 
            'ORCHESTRATION_PROPOSAL', 
            'CONTROLLED_EXECUTION', 
            'IRREVERSIBLE_SETTLEMENT'
        ];

        const currentIndex = hierarchy.indexOf(currentLevel);
        const requiredIndex = hierarchy.indexOf(requiredLevel);

        return currentIndex >= requiredIndex;
    }

    static calculate(source, env) {
        if (env === 'CLASS_I_LAB') return CONFIDENCE_LEVELS.SYNTHETIC_LAB;
        
        if (source === 'coinbase_api_interlock' || source === 'stripe_verified') {
            return CONFIDENCE_LEVELS.INSTITUTIONAL_GROUNDING;
        }

        return CONFIDENCE_LEVELS.OBSERVATIONAL_INGRESS;
    }
}



