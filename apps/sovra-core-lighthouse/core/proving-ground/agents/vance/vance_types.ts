/**
 * © 2026 Xoras Systems. All rights reserved.
 * PROPRIETARY AND CONFIDENTIAL.
 *
 * Alistair Vance Cognitive Sales Engine - TypeScript Type Contracts
 */

export interface LeadMetadata {
    repoUrl: string;
    repoHandle: string;
    prNumber?: number;
    maintainerName?: string;
    starsCount?: number;
    forksCount?: number;
}

export interface IngressLeadRecord {
    rawPayload: string; // The email body, GitHub comment, or PR details
    metadata: LeadMetadata;
    timestamp: string;
}

export interface SanitizedLeadRecord {
    normalizedContent: string; // Visual homoglyphs collapsed, hex/octal sequences decoded
    metadata: LeadMetadata;
    originalPayloadHash: string;
    safetyScore: number; // 0.0 (unsafe) to 1.0 (safe)
}

export interface EnclaveState {
    domainName: string;
    competenceRating: number; // Scale of 0.0 to 1.0 (defaults to 1.0 - System Level)
    confidenceScore: number;
    evaluationLog: string[];
}

export interface HexEnclaveState {
    marketing: EnclaveState;
    communications: EnclaveState;
    sociology: EnclaveState;
    accounting: EnclaveState;
    strategy: EnclaveState;
    epistemology: EnclaveState;
}

export interface HomeostaticState {
    maxLatencyCeilingMs: number;
    activeTokenCap: number;
    accumulatedTokenCost: number;
    systemLoadPct: number;
    baseMonetizationTarget: number; // E.g., $2,000 baseline
    minimumMarginGate: number;     // E.g., $1,000 floor
}

export interface PayoffMatrix {
    dealClosedWon: number;   // Expected payoff if contract signed
    dealClosedLost: number;  // Payoff if lead abandons
    reputationDamage: number;// Risk score of spamming/overpricing
    computeCost: number;     // Token cost penalty
}

export interface SalesObjection {
    category: 'PRICE' | 'TIMING' | 'TRUST' | 'COMPETITION' | 'UNKNOWN';
    description: string;
    rebuttalStrategy: string;
}

export interface CompiledSalesPlan {
    leadId: string;
    pricingOffer: number;      // Dynamic contract proposal value
    appliedDiscount: string;   // E.g., "50% OSS Incentive"
    recommendedTone: 'BUSINESS' | 'BUSINESS_CASUAL' | 'CASUAL' | 'TECHNICAL_ACADEMIC' | 'CRITICAL_MINIMALIST';
    objectionRebuttals: SalesObjection[];
    gameTheoryVerdict: string; // Strategic pay-off rationale
    isValidated: boolean;      // Epistemology verification signature
}

export interface VanceEpisodicMemory {
    id: number;
    timestamp: string;
    leadQuery: string;
    compiledPlan: string;      // JSON string representation of CompiledSalesPlan
    outcomeStatus: 'STAGED' | 'QUALIFIED' | 'WAITING_FOR_APPROVAL' | 'MERGED' | 'CLOSED_WON' | 'CLOSED_LOST';
    feedbackNotes?: string;
}

export interface VanceProceduralRule {
    id?: number;
    contextTrigger: string;    // Context trigger keyword (e.g. "Objection:PRICE")
    ruleDirective: string;     // The behavioral instruction
    successWeight: number;     // Score indicating past success rate
    version: number;
    sealSignature: string;     // Cryptographic seal signature
}
