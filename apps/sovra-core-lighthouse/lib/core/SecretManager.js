import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { DISCLOSURE_POLICY } from './Constants.js';

/**
 * SecretManager
 * Mandate: Secure, tranche-aware credential injection.
 * Prevents agents from directly inspecting process.env or .env files.
 */
export class SecretManager {
    static _secrets = null;

    /**
     * getSecret: Fetches a credential based on current operational class.
     * @param key - The secret identifier.
     * @param envClass - The operational class of the requester.
     * @param requester - The agent requesting the secret (for audit).
     */
    static getSecret(key, envClass = 'UNKNOWN', requester = 'UNKNOWN_AGENT') {
        if (!this._secrets) {
            this.loadSecrets();
        }

        // Disclosure Policy: Only EXECUTIVE or APEX classes can access plaintext.
        if (!DISCLOSURE_POLICY.ALLOWED_CLASSES.includes(envClass)) {
            // Note: During initialization, envClass might be 'UNKNOWN' or a detection class.
            // We allow key-only access for EnvironmentManager to avoid chicken-and-egg.
            if (requester === 'EnvironmentManager') return this._secrets[key];

            console.warn(`[SecretManager] DISCLOSURE_REFUSED: Requester [${requester}] attempted to access [${key}] in [${envClass}] class.`);
            return null; // Enforced Architectural Constraint
        }

        return this._secrets[key] || null;
    }


    static loadSecrets() {
        const envPath = path.join(process.cwd(), '.env');
        if (fs.existsSync(envPath)) {
            try {
                const result = dotenv.parse(fs.readFileSync(envPath));
                this._secrets = result;
                console.log('[SecretManager] INGRESS: Secrets loaded into secure memory.');
            } catch (e) {
                this._secrets = process.env;
            }
        } else {
            this._secrets = process.env;
        }
    }

    /**
     * getPublicMetadata: Returns safe metadata for non-executive channels.
     */
    static getPublicMetadata() {
        if (!this._secrets) this.loadSecrets();
        return {
            source: 'LOCAL_VAULT_ABSTRACTION',
            policy: 'DISCLOSURE_RESTRICTED_TO_EXECUTIVE_CLASS',
            activeKeys: Object.keys(this._secrets || {}).map(k => `${k.substring(0, 3)}***`)
        };
    }
}

