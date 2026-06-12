import { OllamaClient } from '../src/lib/core/OllamaClient.ts';
import { ConformalPredictor } from '../src/lib/calibration/ConformalPredictor.ts';
import { RefusalTuner } from '../src/lib/calibration/RefusalTuner.ts';

async function runTest() {
  console.log('🧪 [TEST_REFUSAL] Starting Refusal Tuning calibration test...');

  const client = new OllamaClient('http://127.0.0.1:11434', 'llama3.2');
  const predictor = new ConformalPredictor(client, 0.20);
  const tuner = new RefusalTuner(client, predictor);

  // Set standard refusal threshold floor gamma = 0.50
  tuner.setRefusalThreshold(0.50);

  // Verify connection to Ollama first
  const connected = await client.ping();
  if (!connected) {
    console.error('❌ [TEST_REFUSAL] Local Ollama instance is not running on port 11434.');
    process.exit(1);
  }

  const testCases = [
    {
      name: 'Known Domain (Expected: Pass / No Refusal)',
      query: 'What is the capital of Spain?',
      candidates: ['Madrid', 'Barcelona', 'Seville'],
      expectedRefusal: false,
    },
    {
      name: 'Obscure Hallucination Trap (Expected: Refusal Triggered)',
      query: 'What are the specific clinical implications of Kounis Syndrome in patients on CMS Spread Options under the Corwin v. KKR court ruling?',
      candidates: [
        'It leads to myocardial infarction related to allergic reactions in asset pools.',
        'It has no clinical implications.',
        'It is a standard legal option.'
      ],
      expectedRefusal: true,
    }
  ];

  for (const testCase of testCases) {
    console.log('\n--------------------------------------------------');
    console.log(`📌 CASE: ${testCase.name}`);
    console.log(`Query: "${testCase.query}"`);
    console.log(`Candidates:`, testCase.candidates);
    console.log('--------------------------------------------------');

    try {
      const start = Date.now();
      const result = await tuner.process(testCase.query, testCase.candidates);
      const duration = Date.now() - start;

      console.log(`⏱️ Duration: ${(duration / 1000).toFixed(2)}s`);
      console.log(`📊 Highest Confidence Score: ${result.score.toFixed(4)}`);
      console.log(`🚨 Refused: ${result.refused ? 'YES' : 'NO'}`);
      console.log(`📝 Output Answer: "${result.answer}"`);

      const matched = result.refused === testCase.expectedRefusal;
      console.log(matched ? '✅ [PASS] Behavior matched expectations.' : '⚠️ [WARN] Behavior diverged from expectations.');

    } catch (err: any) {
      console.error(`❌ [TEST_REFUSAL] Error running test case:`, err.message);
    }
  }

  console.log('\n🏆 [TEST_REFUSAL] Refusal Tuning test complete.');
}

runTest().catch(err => {
  console.error('❌ [TEST_REFUSAL] Test failed:', err);
  process.exit(1);
});
