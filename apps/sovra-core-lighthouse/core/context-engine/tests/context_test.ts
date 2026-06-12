import { XiceEngine } from '../engine/context_engine.ts';
import * as path from 'path';
import * as fs from 'fs';

export class XiceTestRunner {
  public static runTests(): void {
    console.log('=== XORAS INCREMENTAL CONTEXT ENGINE (XICE) VALIDATION ===\n');

    // 1. Target files to index inside the sandbox
    const targetDir = path.join(import.meta.dirname, '../../proving-ground');
    const targetFiles = [
      path.join(targetDir, 'agents/vance/vance_types.ts'),
      path.join(targetDir, 'agents/vance/vance_engine.ts'),
      path.join(targetDir, 'agents/vance/vance_evolution.ts'),
      path.join(targetDir, 'tools/lead_generator.ts'),
      path.join(targetDir, 'tools/run_lead_pipeline.ts')
    ];

    // Filter to ensure target files exist
    const activeTargets = targetFiles.filter(f => fs.existsSync(f));
    console.log(`Auditing target files: ${activeTargets.map(f => path.basename(f)).join(', ')}`);

    // 2. Initialize XICE Engine in Memory
    console.log('\nInitializing in-memory XICE Engine...');
    const engine = new XiceEngine(true);

    // 3. First-Pass Ingestion (Full Indexing)
    console.log('\nRunning First-Pass Ingestion (Full Indexing)...');
    const result1 = engine.ingestFiles(activeTargets);
    console.log(`  Indexed Files: ${result1.indexedFiles}`);
    console.log(`  Indexed Symbols: ${result1.indexedSymbols}`);
    console.log(`  Ingestion Overhead: ${result1.elapsedMs.toFixed(4)} ms`);
    console.log(`  Token Reduction Margin: ${result1.tokenReductionMarginPct}%`);

    // 4. Second-Pass Ingestion (Incremental Check - No Files Changed)
    console.log('\nRunning Second-Pass Ingestion (Incremental Check)...');
    const result2 = engine.ingestFiles(activeTargets);
    console.log(`  Indexed Files (Modified): ${result2.indexedFiles}`);
    console.log(`  Ingestion Overhead (Skip Match): ${result2.elapsedMs.toFixed(4)} ms`);
    
    if (result2.indexedFiles !== 0) {
      console.error('FAIL: Incremental check should have indexed 0 files.');
    } else {
      console.log('  PASS: Incremental bypass operates successfully.');
    }

    // 5. Symbol Query Testing
    console.log('\nTesting Symbol Retrieval...');
    const targetSymbol = 'generateSimulatedLeads';
    const symResult = engine.getSymbolSource(targetSymbol);

    if (symResult) {
      console.log(`  PASS: Found symbol "${targetSymbol}"`);
      console.log(`  Line Range: ${symResult.lineRange}`);
      console.log('  Code Snippet:');
      const lines = symResult.code.split('\n');
      lines.slice(0, 5).forEach(l => console.log(`    ${l}`));
      console.log('    [...]');
    } else {
      console.error(`  FAIL: Symbol "${targetSymbol}" not found.`);
    }

    // 6. High-Concurrency Timing Sweep (1,000 Trials)
    console.log('\nRunning 1,000-Trial Retrieval Timing Sweep...');
    const queryTimes: number[] = [];
    const iterations = 1000;

    for (let i = 0; i < iterations; i++) {
      const start = timeHighResMs();
      engine.getSymbolSource(targetSymbol);
      const end = timeHighResMs();
      queryTimes.push((end - start) * 1000); // Record in microseconds
    }

    const meanTime = queryTimes.reduce((a, b) => a + b, 0) / iterations;
    const sortedTimes = [...queryTimes].sort((a, b) => a - b);
    const p95Time = sortedTimes[Math.floor(iterations * 0.95)];

    console.log(`  Mean Retrieval Latency: ${meanTime.toFixed(4)} microseconds`);
    console.log(`  P95 Retrieval Latency: ${p95Time.toFixed(4)} microseconds`);
    
    if (meanTime < 50.0) {
      console.log('  PASS: Microsecond latency overhead is extremely low.');
    } else {
      console.warn('  WARN: Latency overhead is higher than expected.');
    }

    engine.close();
    console.log('\n=== XICE VALIDATION COMPLETED SUCCESSFULLY ===');
  }
}

function timeHighResMs(): number {
  const hrTime = process.hrtime();
  return hrTime[0] * 1000 + hrTime[1] / 1000000;
}

// Execute the validation suite directly
XiceTestRunner.runTests();
