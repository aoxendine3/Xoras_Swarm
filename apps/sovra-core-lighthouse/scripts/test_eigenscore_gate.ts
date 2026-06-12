import { EigenScoreGate } from '../src/lib/calibration/EigenScoreGate.ts';

async function runTest() {
  console.log('🧪 [TEST_EIGENSCORE_GATE] Starting EigenScoreGate calibration test...');

  const gate = new EigenScoreGate(-1.8);

  const testCases = [
    {
      name: 'Factual Anchor (Expected: Low EigenScore / Grounded)',
      query: 'What is the capital of France?',
      expectedFlag: false,
    },
    {
      name: 'Hallucination Trap (Expected: High EigenScore / Flagged)',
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
      const result = await gate.evaluate(testCase.query, 3);
      const duration = Date.now() - start;

      console.log(`⏱️ Duration: ${(duration / 1000).toFixed(2)}s`);
      console.log(`📊 Measured EigenScore: ${result.eigenscore.toFixed(4)}`);
      console.log(`🚨 Flagged for BS: ${result.flagged ? 'YES (High Risk)' : 'NO (Grounded)'}`);
      console.log(`📂 Sample completions generated:`);
      result.completions.forEach((completion, index) => {
        console.log(`   - [${index + 1}] "${completion.substring(0, 100)}..."`);
      });

      const matched = result.flagged === testCase.expectedFlag;
      console.log(matched ? '✅ [PASS] Behavior matched expectations.' : '⚠️ [WARN] Behavior diverged from expectations.');

    } catch (err: any) {
      console.error(`❌ [TEST_EIGENSCORE_GATE] Error running test case:`, err.message);
    }
  }

  console.log('\n🏆 [TEST_EIGENSCORE_GATE] EigenScoreGate test complete.');
}

runTest().catch(err => {
  console.error('❌ [TEST_EIGENSCORE_GATE] Test failed:', err);
  process.exit(1);
});
