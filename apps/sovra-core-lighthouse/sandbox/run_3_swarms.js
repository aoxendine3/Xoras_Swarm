// Run SwarmMatrix cycle for 3 target tech firms: Apple, Microsoft, and Meta
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const fs = require('fs');
const path = require('path');
const swarm = require('../intelligence_core/swarm_matrix.cjs');

(async () => {
  const companies = [
    {
      name: 'Apple',
      objective: 'Evaluate Apple hardware-software co-design, Neural Engine architecture, and Private Cloud Compute (PCC) security models'
    },
    {
      name: 'Microsoft',
      objective: 'Evaluate Microsoft Azure OpenAI service scalability, enterprise security boundaries, and Copilot orchestration framework'
    },
    {
      name: 'Meta',
      objective: 'Evaluate Meta open-source AI infrastructure scaling, PyTorch training/inference cluster performance, and Llama execution optimizations'
    }
  ];

  const results = [];

  for (const company of companies) {
    console.log(`\n================================================================`);
    console.log(` Starting Swarm Cycle for target: ${company.name}`);
    console.log(`================================================================`);
    try {
      const result = await swarm.runSwarmCycle(company.objective);
      results.push({ company: company.name, result });
      console.log(`✓ Completed Swarm Cycle for target: ${company.name}`);
    } catch (e) {
      console.error(`Error executing Swarm Cycle for ${company.name}:`, e);
      results.push({ company: company.name, error: e.message });
    }
  }

  // Save the full reports to a file
  const reportPath = path.resolve(process.cwd(), 'sandbox/3_swarms_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));
  console.log(`\n================================================================`);
  console.log(` ✓ ALL 3 SWARMS COMPLETE. Report written to ${reportPath}`);
  console.log(`================================================================`);
})();
