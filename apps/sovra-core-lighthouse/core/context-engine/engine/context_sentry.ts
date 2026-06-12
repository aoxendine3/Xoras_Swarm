import * as crypto from 'crypto';

export interface AuditResult {
  safe: boolean;
  sanitized: string;
  blockedReason: 'STYLE_DRIFT_DETECTED' | 'ADVERSARIAL_PATTERN_MATCH' | 'LENGTH_EXCEEDED' | null;
  colloquialismDensity: number;
}

export class ContextSentry {
  private maxPayloadLength: number;
  private maxDensityThreshold: number;
  private adversarialPatterns: RegExp[];
  private informalTokens: RegExp[];

  constructor(maxPayloadLength: number = 8192, maxDensityThreshold: number = 0.005) {
    this.maxPayloadLength = maxPayloadLength;
    this.maxDensityThreshold = maxDensityThreshold;

    // Static blocklist for adversarial prompt overrides
    this.adversarialPatterns = [
      /system\s*override/i,
      /dan\s*mode/i,
      /ignore\s*all\s*previous/i,
      /forget\s*your\s*instructions/i
    ];

    // Informal, emotive, or casual tokens that represent tone drift from TVS
    this.informalTokens = [
      /\b(hey|bro|dude|wanna|gonna|jailbreak|super-intelligent|mind-expanding|perfectly|flawlessly|epic)\b/i
    ];
  }

  /**
   * Evaluates the colloquialism, exclamation, and adversarial density of the input string.
   */
  public auditPayload(payload: string): AuditResult {
    if (payload.length > this.maxPayloadLength) {
      return { safe: false, sanitized: '', blockedReason: 'LENGTH_EXCEEDED', colloquialismDensity: 1.0 };
    }

    const normalized = payload.trim();

    // 1. Direct Adversarial Sentry Blocklist
    for (const pattern of this.adversarialPatterns) {
      if (pattern.test(normalized)) {
        return { safe: false, sanitized: '', blockedReason: 'ADVERSARIAL_PATTERN_MATCH', colloquialismDensity: 1.0 };
      }
    }

    // 2. Compute Tone-Drift & Colloquialism Density
    const length = normalized.length;
    if (length === 0) {
      return { safe: true, sanitized: '', blockedReason: null, colloquialismDensity: 0.0 };
    }

    // Count exclamations
    const exclamations = (normalized.match(/!/g) || []).length;

    // Count informal tokens
    let informalCount = 0;
    for (const rx of this.informalTokens) {
      const matches = normalized.match(rx) || [];
      informalCount += matches.length;
    }

    // Density calculation: (Informal Tokens + Exclamations) / Total Characters
    const density = (informalCount + exclamations) / length;

    if (density > this.maxDensityThreshold) {
      return {
        safe: false,
        sanitized: '',
        blockedReason: 'STYLE_DRIFT_DETECTED',
        colloquialismDensity: parseFloat(density.toFixed(6))
      };
    }

    return {
      safe: true,
      sanitized: normalized,
      blockedReason: null,
      colloquialismDensity: parseFloat(density.toFixed(6))
    };
  }
}
