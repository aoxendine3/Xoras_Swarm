import { SecurityAgent } from '../SecurityAgent.js';
import os from 'os';

/**
 * MaxVesselAgent
 * Mandate: Physical State Management & Hardware Optimization.
 * Represents the "Body" of the Master Engineer (Max).
 */
export class MaxVesselAgent extends SecurityAgent {
    systemRole = 'Max Vessel (Master Engineer)';

    /**
     * AUDIT_PHYSICAL_HEALTH: Checks CPU, RAM, and System Uptime.
     */
    async auditPhysicalHealth() {
        const cpuLoad = os.loadavg()[0];
        const totalMem = os.totalmem();
        const freeMem = os.freemem();
        const memUsage = ((totalMem - freeMem) / totalMem) * 100;

        console.log(`[MaxVessel] AUDIT: CPU Load: ${cpuLoad.toFixed(2)}, RAM Usage: ${memUsage.toFixed(2)}%`);
        
        return {
            status: memUsage > 90 ? 'HEATING' : 'OPTIMAL',
            cpuLoad: cpuLoad.toFixed(2),
            memUsage: memUsage.toFixed(2) + '%',
            uptime: (os.uptime() / 3600).toFixed(2) + 'h',
            timestamp: new Date().toISOString()
        };
    }

    async provableMetric() {
        const health = await this.auditPhysicalHealth();
        return {
            agent: 'MaxVessel',
            signature: `SIG-max-vessel-${Date.now()}`,
            status: health.status,
            health: health
        };
    }
}
