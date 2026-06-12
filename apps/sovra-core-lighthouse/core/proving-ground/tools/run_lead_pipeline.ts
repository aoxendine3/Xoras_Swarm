import { LeadGenerator } from './lead_generator.ts';
import type { Lead } from './lead_generator.ts';
import * as fs from 'fs';
import * as path from 'path';

interface Template {
  id: string;
  subject: string;
  body: string;
}

interface TemplateFile {
  templates: Template[];
}

export class LeadPipelineRunner {
  private generator: LeadGenerator;
  private templatesPath: string;

  constructor() {
    this.generator = new LeadGenerator();
    this.templatesPath = path.join(import.meta.dirname, '../data/outreach_templates.json');
  }

  public executePipeline(): void {
    console.log('--- STARTING LEAD ACQUISITION PIPELINE ---');
    
    // 1. Generate and save simulated leads
    const leads = this.generator.generateSimulatedLeads();
    this.generator.saveLeads(leads);
    console.log(`Successfully generated and saved ${leads.length} target leads to leads.json.`);

    // 2. Load templates
    if (!fs.existsSync(this.templatesPath)) {
      console.error('Error: outreach_templates.json not found.');
      return;
    }
    const templatesData = fs.readFileSync(this.templatesPath, 'utf-8');
    const { templates } = JSON.parse(templatesData) as TemplateFile;

    // 3. Process each lead and render corresponding template
    leads.forEach((lead, idx) => {
      console.log(`\nProcessing Lead [${idx + 1}/${leads.length}] - ${lead.companyName}`);
      console.log(`  Target Email: ${lead.contactEmail}`);
      console.log(`  Reported Latency: ${lead.detectedLatencyMs}ms`);
      
      // Select template based on type (latency vs timing)
      const templateId = lead.pipelineType.includes('Queue') ? 'tpl_timing_hardening' : 'tpl_latency_audit';
      const template = templates.find(t => t.id === templateId) || templates[0];
      
      // Render template body
      const renderedBody = template.body
        .replace('{{detectedLatencyMs}}', lead.detectedLatencyMs.toString())
        .replace('{{pipelineType}}', lead.pipelineType);

      console.log('  --- RENDERED OUTBOUND MESSAGE ---');
      console.log(`  Subject: ${template.subject}`);
      console.log('  Body Snippet:');
      const lines = renderedBody.split('\n');
      lines.slice(0, 4).forEach(line => console.log(`    ${line}`));
      console.log('    [...Remainder of message omitted for console readability...]');
      console.log('  ---------------------------------');
    });

    console.log('\n--- LEAD ACQUISITION PIPELINE COMPLETED ---');
  }
}

// Execute the pipeline directly
const runner = new LeadPipelineRunner();
runner.executePipeline();
