/**
 * Vanguard Institutional Constants (v0.4.0)
 * Mandate: Shared operational definitions to prevent circular dependencies.
 */

export const OPERATIONAL_CLASSES = {
    CLASS_I_LAB: 'DEVELOPMENT_SANDBOX',
    CLASS_II_SHADOW: 'STAGING_SHADOW_LEDGER',
    CLASS_III_EXECUTIVE: 'PRODUCTION_LIVE_FIRE',
    CLASS_IV_APEX: 'TEE_ENCLAVE_SECURE'
};

export const TRUST_HIERARCHY = {
    INTERNAL_VERIFICATION: 'INTERNAL',     // Verified by internal logic.
    REPRODUCIBLE: 'REPRODUCIBLE',           // Can be rerun by another engineer.
    INDEPENDENTLY_AUDITED: 'AUDITED',       // Validated by third-party.
    FORMALLY_VERIFIED: 'FORMAL'             // Mathematically proven (TEE/ZK).
};

export const CERTAINTY_CATEGORIES = {
    OBSERVED: 'OBSERVED',           // Raw data from external sensor/API.
    CLAIMED: 'CLAIMED',             // Asserted by an agent or user.
    SIMULATED: 'SIMULATED',         // Generated in LAB environment.
    VERIFIED: 'VERIFIED',           // Cross-checked against institutional source.
    FINALIZED: 'FINALIZED'          // Mathematically anchored (On-chain/TEE).
};

export const DISCLOSURE_POLICY = {
    ALLOWED_CLASSES: [
        OPERATIONAL_CLASSES.CLASS_III_EXECUTIVE,
        OPERATIONAL_CLASSES.CLASS_IV_APEX,
        'PRODUCTION_LIVE_FIRE', // Legacy compatibility
        'TEE_ENCLAVE_SECURE'     // Legacy compatibility
    ]
};

