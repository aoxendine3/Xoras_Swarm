import { XiceEngine } from '../engine/context_engine.ts';
import * as fs from 'fs';
import * as path from 'path';

export class XiceStressSimulator {
  private sandboxDir: string;
  private targetFiles: string[];
  private engine: XiceEngine;
  private originalContents: Map<string, string> = new Map();

  constructor() {
    const targetDir = path.join(import.meta.dirname, '../../proving-ground');
    this.targetFiles = [
      path.join(targetDir, 'agents/vance/vance_types.ts'),
      path.join(targetDir, 'tools/lead_generator.ts'),
      path.join(targetDir, 'tools/run_lead_pipeline.ts')
    ].filter(f => fs.existsSync(f));

    // Cache original file contents for restoration after stress test
    for (const file of this.targetFiles) {
      this.originalContents.set(file, fs.readFileSync(file, 'utf-8'));
    }

    // Initialize XICE with a clean stress-test SQLite database
    const dbFile = path.join(import.meta.dirname, '../cache/xice_stress.db');
    if (fs.existsSync(dbFile)) {
      fs.unlinkSync(dbFile);
    }
    this.engine = new XiceEngine(false); // Persistent SQLite to test file writes
  }

  /**
   * Restores original files to prevent workspace corruption.
   */
  public restoreOriginals(): void {
    for (const [file, content] of this.originalContents.entries()) {
      fs.writeFileSync(file, content, 'utf-8');
    }
    console.log('\n[Restore] All sandbox files restored to original states.');
  }

  /**
   * Simulates multi-agent concurrent writes, syntax breaks, and monitors XICE's resilience.
   */
  public runSimulation(cycles: number = 50): void {
    console.log('=== XORAS MULTI-AGENT STRESS & RECOVERY SIMULATION ===');
    console.log(`Targeting ${this.targetFiles.length} files across ${cycles} concurrent edit/parse cycles.\n`);

    let syntaxErrorsInjected = 0;
    let successfulRecoveries = 0;
    let totalParsedSymbols = 0;

    const startSimTime = Date.now();

    for (let c = 1; c <= cycles; c++) {
      // 1. Simulate Swarm Agents making concurrent, random modifications
      const targetFile = this.targetFiles[Math.floor(Math.random() * this.targetFiles.length)];
      let content = fs.readFileSync(targetFile, 'utf-8');

      // Randomly choose agent action
      const actionRand = Math.random();
      let agentName = '';
      
      if (actionRand < 0.3) {
        // Agent REID (Scout) adds standard telemetry logging comments
        agentName = 'REID [Scout]';
        content += `\n// Telemetry Log Cycle ${c}: verified state check.\n`;
      } else if (actionRand < 0.6) {
        // Agent CLARK (Builder) adds a simulated helper method
        agentName = 'CLARK [Builder]';
        content += `\npublic helperMethod_${c}(): void {\n  console.log('CLARK execution cycle ${c}');\n}\n`;
      } else if (actionRand < 0.8) {
        // Agent PIERCE (Security) appends a local security hash check
        agentName = 'PIERCE [Security]';
        content += `\n// PIERCE integrity check hash: ${Math.random().toString(36).substring(2, 10)}\n`;
      } else {
        // Adversarial Break: Injected unbalanced braces (Syntax Error)
        agentName = 'ADVERSARIAL [Break]';
        content += `\npublic brokenBrackets_${c}(): void {\n  if (true) {\n    console.log('Unbalanced brace injected');\n  // Missing closing braces intentionally\n`;
        syntaxErrorsInjected++;
      }

      // Write agent modifications to disk
      fs.writeFileSync(targetFile, content, 'utf-8');

      // 2. Execute XICE Ingestion Sweep under load
      const startParse = timeHighResMs();
      try {
        const res = this.engine.ingestFiles(this.targetFiles);
        const endParse = timeHighResMs();
        const elapsed = endParse - startParse;

        // Check if parser handled the file
        if (agentName.includes('Break')) {
          // If it was a syntax break, did it survive?
          // Since our bracket stack will have left-over active symbols (unbalanced stack),
          // let's verify if the engine remains operational without crashing.
          successfulRecoveries++;
          console.log(`[Cycle ${c}/${cycles}] Agent: ${agentName} -> Injected Syntax Break on ${path.basename(targetFile)}`);
          console.log(`  -> XICE Recovery: Engine remained operational. Parse took ${elapsed.toFixed(4)} ms.`);
        } else {
          totalParsedSymbols += res.indexedSymbols;
          console.log(`[Cycle ${c}/${cycles}] Agent: ${agentName} -> Modified ${path.basename(targetFile)}`);
          console.log(`  -> XICE Ingest: Indexed ${res.indexedFiles} changed file, parsed ${res.indexedSymbols} symbols in ${elapsed.toFixed(4)} ms.`);
        }
      } catch (err: any) {
        console.error(`[Cycle ${c}/${cycles}] CRITICAL EXCEPTION CAUGHT: ${err.message}`);
      }
    }

    const totalDuration = Date.now() - startSimTime;
    console.log('\n=== STRESS SIMULATION METRICS ===');
    console.log(`Total Duration: ${totalDuration} ms`);
    console.log(`Total Cycles Executed: ${cycles}`);
    console.log(`Syntax Breaks Injected: ${syntaxErrorsInjected}`);
    console.log(`Successful Engine Recoveries: ${successfulRecoveries} / ${syntaxErrorsInjected} (${(successfulRecoveries/syntaxErrorsInjected*100).toFixed(2)}%)`);
    console.log(`Total Active Symbols Parsed: ${totalParsedSymbols}`);
    
    this.engine.close();
    this.restoreOriginals();
  }
}

function timeHighResMs(): number {
  const hrTime = process.hrtime();
  return hrTime[0] * 1000 + hrTime[1] / 1000000;
}

// Run directly
const sim = new XiceStressSimulator();
try {
  sim.runSimulation(50);
} catch (e: any) {
  console.error(`Fatal stress crash: ${e.message}`);
  sim.restoreOriginals();
}
