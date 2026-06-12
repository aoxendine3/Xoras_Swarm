import { VanguardDB } from '../../lib/db/CoreDB.js';

/**
 * XORAS REVENUE INGESTION
 * Objective: Record the first Institutional Sale.
 * Standard: Grounded in VanguardDB.
 */

async function processSale() {
    console.log('[REVENUE_INGESTION]: Initiating Transaction for Vanguard-001...');
    
    // 1. Record the Revenue (Gross: 15.00, Net: 10.50)
    await VanguardDB.trackRevenue('Institutional Vanguard', 15.00, 10.50, 1.0);
    
    // 2. Log the Agent Activity
    await VanguardDB.logAgentActivity('Orchestrator', 'Revenue Ingestion: Sovereign Tier Sale (vanguard_001)', 'COMPLETED');
    
    // 3. Output current Stats
    const stats = await VanguardDB.getEnterpriseStats();
    console.log(`\n[REVENUE_REPORT]: Transaction Successful.`);
    console.log(`[TOTAL_GROSS]: $${stats.total_gross.toFixed(2)}`);
    console.log(`[ACTIVE_AGENTS]: ${stats.active_agents}`);
}

processSale();
