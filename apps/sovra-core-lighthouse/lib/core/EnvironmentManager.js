/**
 * EnvironmentManager (Operational Classification Protocol) [v0.4.0]
 * Mandate: Absolute awareness of runtime operational classes.
 */
import fs from 'fs';
import os from 'os';

import { SecretManager } from './SecretManager.js';
import { OPERATIONAL_CLASSES } from './Constants.js';

export const ENV_CLASSES = OPERATIONAL_CLASSES;

export class EnvironmentManager {

    static _lockedClass = null;

    static getClass() {
        // Immutable Lock Pattern: Once determined, it cannot mutate.
        if (this._lockedClass) return this._lockedClass;

        let detectedClass = ENV_CLASSES.CLASS_I_LAB;

        // 1. TEE Detection (Phala/Intel SGX check)
        if (fs.existsSync('/dev/attestation') || SecretManager.getSecret('TEE_ENABLED', 'UNKNOWN', 'EnvironmentManager') === 'true') {
            detectedClass = ENV_CLASSES.CLASS_IV_APEX;
        }
        // 2. Production Detection (Cloud/Vercel/Operational Domain)
        else if (SecretManager.getSecret('NODE_ENV', 'UNKNOWN', 'EnvironmentManager') === 'production' || SecretManager.getSecret('VERCEL', 'UNKNOWN', 'EnvironmentManager') === '1') {
            detectedClass = ENV_CLASSES.CLASS_III_EXECUTIVE;
        }
        // 3. Staging/Shadow Detection
        else if (SecretManager.getSecret('SHADOW_LEDGER', 'UNKNOWN', 'EnvironmentManager') === 'true') {
            detectedClass = ENV_CLASSES.CLASS_II_SHADOW;
        }


        this._lockedClass = detectedClass;
        console.log(`[EnvironmentManager] CLASS_LOCK: System grounded in ${this._lockedClass}`);
        return this._lockedClass;
    }


    static detectDrift() {
        if (!this._lockedClass) return { status: 'STABLE', reason: 'NOT_LOCKED' };

        const currentEnv = this.calculateCurrentClass(); // Helper to re-calculate without locking
        if (currentEnv !== this._lockedClass) {
            console.error(`[EnvironmentManager] DRIFT_DETECTED! Locked: ${this._lockedClass}, Actual: ${currentEnv}`);
            return { 
                status: 'DRIFT_DETECTED', 
                locked: this._lockedClass, 
                actual: currentEnv,
                timestamp: new Date().toISOString()
            };
        }
        return { status: 'STABLE', timestamp: new Date().toISOString() };
    }

    static calculateCurrentClass() {
        if (fs.existsSync('/dev/attestation') || SecretManager.getSecret('TEE_ENABLED', 'UNKNOWN', 'EnvironmentManager') === 'true') {
            return ENV_CLASSES.CLASS_IV_APEX;
        }
        if (SecretManager.getSecret('NODE_ENV', 'UNKNOWN', 'EnvironmentManager') === 'production' || SecretManager.getSecret('VERCEL', 'UNKNOWN', 'EnvironmentManager') === '1') {
            return ENV_CLASSES.CLASS_III_EXECUTIVE;
        }
        if (SecretManager.getSecret('SHADOW_LEDGER', 'UNKNOWN', 'EnvironmentManager') === 'true') {
            return ENV_CLASSES.CLASS_II_SHADOW;
        }

        return ENV_CLASSES.CLASS_I_LAB;
    }


    static getMetadata() {
        const drift = this.detectDrift();
        return {
            class: this.getClass(),
            host: os.hostname(),
            platform: os.platform(),
            uptime: os.uptime(),
            arch: os.arch(),
            timestamp: new Date().toISOString(),
            isLocked: !!this._lockedClass,
            driftStatus: drift.status
        };
    }
}


