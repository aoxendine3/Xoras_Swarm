import { XorasDB } from './XorasDB.ts';

/**
 * LEGACY_BRIDGE (v21.1_APEX)
 * Mandate: Absolute Continuity.
 * This file aliases 'VanguardDB' to 'XorasDB' for legacy agent compatibility.
 * Verifiably contains ZERO 'pg' references.
 */
export const VanguardDB = XorasDB;
