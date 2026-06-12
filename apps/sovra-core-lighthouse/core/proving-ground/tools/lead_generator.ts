import * as fs from 'fs';
import * as path from 'path';

export interface Lead {
  id: string;
  companyName: string;
  website: string;
  contactEmail: string;
  detectedLatencyMs: number;
  pipelineType: string;
  auditStatus: 'pending' | 'completed';
}

export class LeadGenerator {
  private databasePath: string;

  constructor() {
    this.databasePath = path.join(import.meta.dirname, '../data/leads.json');
  }

  /**
   * Simulates scanning a target registry of public endpoints to check latency metrics.
   * In a production environment, this would hit real public APIs or web portals.
   */
  public generateSimulatedLeads(): Lead[] {
    const targets = [
      { name: 'Apex Logistics Ltd', domain: 'apex-logistics-dummy.com', pipeline: 'SQLite-WAL' },
      { name: 'Global Delta Retail', domain: 'global-delta-dummy.com', pipeline: 'PostgreSQL-Queue' },
      { name: 'Alpha FinTech Solutions', domain: 'alpha-fintech-dummy.com', pipeline: 'Node-EventLoop' },
      { name: 'SME Portal Systems', domain: 'sme-portal-dummy.com', pipeline: 'SQLite-Memory' }
    ];

    const leads: Lead[] = targets.map((target, idx) => {
      // Simulate checking transaction latency
      const baselineLatency = 120 + Math.random() * 800; // 120ms to 920ms
      return {
        id: `lead_${Date.now()}_${idx}`,
        companyName: target.name,
        website: `https://${target.domain}`,
        contactEmail: `operations@${target.domain}`,
        detectedLatencyMs: parseFloat(baselineLatency.toFixed(2)),
        pipelineType: target.pipeline,
        auditStatus: 'pending'
      };
    });

    return leads;
  }

  /**
   * Saves the generated leads to leads.json for processing.
   */
  public saveLeads(leads: Lead[]): void {
    fs.writeFileSync(this.databasePath, JSON.stringify(leads, null, 2), 'utf-8');
  }

  /**
   * Loads leads from leads.json.
   */
  public loadLeads(): Lead[] {
    if (!fs.existsSync(this.databasePath)) {
      return [];
    }
    const data = fs.readFileSync(this.databasePath, 'utf-8');
    return JSON.parse(data) as Lead[];
  }
}
