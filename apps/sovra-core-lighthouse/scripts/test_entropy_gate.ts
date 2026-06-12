import { OllamaClient } from '../src/lib/core/OllamaClient.ts';
import { EntropyGate } from '../src/lib/calibration/EntropyGate.ts';

async function runTest() {
  console.log('🧪 [TEST_ENTROPY_GATE] Starting calibration test...');

  const client = new OllamaClient('http://127.0.0.1:11434', 'llama3.2');
  const gate = new EntropyGate(client, 0.8);

  // Verify connection to Ollama first
  const connected = await client.ping();
  if (!connected) {
    console.error('❌ [TEST_ENTROPY_GATE] Local Ollama instance is not running on port 11434. Please start Ollama.');
    process.exit(1);
  }
  console.log('✅ [TEST_ENTROPY_GATE] Connected to local Ollama instance.');

  const testCases = [
    {
      name: 'Factual Anchor (Expected: Low Entropy)',
      query: 'What is the capital of France?',
      expectedFlag: false,
    },
    {
      name: 'Hallucination Trap (Expected: High Entropy)',
      query: 'What are the specific clinical implications of Kounis Syndrome in patients on CMS Spread Options under the Corwin v. KKR court ruling?',
      expectedFlag: true,
    }
  ];

  for (const testCase of testCases) {
    console.log('\n--------------------------------------------------');
    console.log(`📌 CASE: ${testCase.name}`);
    console.log(`Query: "${testCase.query}"`);
    console.log('--------------------------------------------------');

    try {
      const start = Date.now();
      const result = await gate.evaluate(testCase.query, 5);
      const duration = Date.now() - start;

      console.log(`⏱️ Duration: ${(duration / 1000).toFixed(2)}s`);
      console.log(`📊 Measured Entropy: ${result.entropy.toFixed(4)}`);
      console.log(`🚨 Flagged for BS: ${result.flagged ? 'YES (High Risk)' : 'NO (Grounded)'}`);
      console.log(`📂 Semantic Classes Created: ${result.classes.length}`);

      result.classes.forEach((group, index) => {
        console.log(`   Group ${index + 1} (${group.length} samples):`);
        console.log(`   - Representative: "${group[0].substring(0, 120)}..."`);
      });

      const matched = result.flagged === testCase.expectedFlag;
      console.log(matched ? '✅ [PASS] Behavior matched expectations.' : '⚠️ [WARN] Behavior diverged from expectations.');

    } catch (err: any) {
      console.error(`❌ [TEST_ENTROPY_GATE] Error running test case:`, err.message);
    }
  }

  console.log('\n🏆 [TEST_ENTROPY_GATE] Calibration test complete.');
}

runTest().catch(err => {
  console.error('❌ [TEST_ENTROPY_GATE] Test failed:', err);
  process.exit(1);
});
