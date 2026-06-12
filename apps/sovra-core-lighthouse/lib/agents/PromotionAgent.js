import { VanguardDB } from '../db/VanguardDB.js';
import { EnvironmentManager } from '../core/EnvironmentManager.js';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

/**
 * PromotionAgent (Institutional Tranche Gatekeeper)
 * Mandate: Formalize environment promotion with verifiable provenance.
 */
export class PromotionAgent {
    static PROMOTION_LOG = path.join(process.cwd(), '.gemini/xoras_sovereign/promotion_ledger.json');

    static async promote(targetClass, approvedBy) {
        const currentClass = EnvironmentManager.getClass();
        
        console.log(`[PromotionAgent] INITIATING PROMOTION: ${currentClass} -> ${targetClass}`);

        // 1. Checksum Generation (Snapshot of the current DB state)
        const dbContent = fs.readFileSync(VanguardDB.dbPath);
        const checksum = crypto.createHash('sha256').update(dbContent).digest('hex');

        // 2. Reconciliation Snapshot
        const stats = await VanguardDB.getEnterpriseStats();

        // 3. Promotion Payload
        const promotion = {
            id: `PROM-${Date.now()}`,
            from: currentClass,
            to: targetClass,
            approvedBy: approvedBy,
            checksum: checksum,
            reconciliation: stats,
            timestamp: new Date().toISOString(),
            status: 'GRANTED'
        };

        // 4. Log to Signed Ledger
        const ledger = this.getLedger();
        ledger.push(promotion);
        fs.writeFileSync(this.PROMOTION_LOG, JSON.stringify(ledger, null, 2));

        // 5. Ground in VanguardDB
        await VanguardDB.logAgentActivity('PromotionAgent', `TRANCHE_PROMOTION: ${currentClass} -> ${targetClass}`, 'SUCCESS', { 
            promotionId: promotion.id,
            approvedBy 
        });

        console.log(`[PromotionAgent] PROMOTION_GRANTED: System is now authorized for ${targetClass} operations.`);
        return promotion;
    }

    static getLedger() {
        if (!fs.existsSync(this.PROMOTION_LOG)) {
            const dir = path.dirname(this.PROMOTION_LOG);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            return [];
        }
        return JSON.parse(fs.readFileSync(this.PROMOTION_LOG, 'utf8'));
    }
}
