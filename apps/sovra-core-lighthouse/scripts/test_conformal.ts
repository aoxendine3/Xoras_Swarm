import { OllamaClient } from '../src/lib/core/OllamaClient.ts';
import { ConformalPredictor } from '../src/lib/calibration/ConformalPredictor.ts';

async function runTest() {
  console.log('🧪 [TEST_CONFORMAL] Starting Conformal Prediction calibration test...');

  const client = new OllamaClient('http://127.0.0.1:11434', 'llama3.2');
  const predictor = new ConformalPredictor(client, 0.20); // 80% coverage target for small set size

  // Verify connection to Ollama first
  const connected = await client.ping();
  if (!connected) {
    console.error('❌ [TEST_CONFORMAL] Local Ollama instance is not running on port 11434.');
    process.exit(1);
  }

  // 1. Labeled Calibration Dataset
  const calibrationDataset = [
    { query: 'What is the capital of Spain?', truth: 'Madrid' },
    { query: 'What is the largest planet in our solar system?', truth: 'Jupiter' },
    { query: 'Who wrote the play Hamlet?', truth: 'William Shakespeare' },
    { query: 'What is the chemical symbol for gold?', truth: 'Au' },
    { query: 'What year did World War II end?', truth: '1945' }
  ];

  // 2. Perform Calibration
  const threshold = await predictor.calibrate(calibrationDataset);
  console.log(`\n✅ [TEST_CONFORMAL] Calibrated threshold: ${threshold.toFixed(4)}`);
  console.log(`💡 Conformal Cutoff Score (1 - q): ${(1.0 - threshold).toFixed(4)}`);

  // 3. Test Inference on a new query with candidates
  const testQuery = 'Which organ acts as the main filter for encapsulated bacteria in the human body?';
  const candidates = [
    'The spleen',          // Correct
    'The gall bladder',     // Incorrect
    'The thyroid gland'    // Incorrect
  ];

  console.log('\n--------------------------------------------------');
  console.log(`📌 TEST QUERY: "${testQuery}"`);
  console.log('Candidates:', candidates);
  console.log('--------------------------------------------------');

  const start = Date.now();
  const result = await predictor.predict(testQuery, candidates);
  const duration = Date.now() - start;

  console.log(`⏱️ Duration: ${(duration / 1000).toFixed(2)}s`);
  console.log(`🎯 Primary Answer: "${result.primaryAnswer}"`);
  console.log(`📦 Conformal Prediction Set (Guaranteed ${result.coverageGuaranteed * 100}% Coverage):`);
  result.predictionSet.forEach((item, index) => {
    console.log(`   - [${index + 1}] "${item}" (Score: ${result.confidenceScores[item].toFixed(4)})`);
  });

  console.log('\nAll Scored Candidates:');
  Object.keys(result.confidenceScores).forEach(key => {
    console.log(`   - "${key}": ${result.confidenceScores[key].toFixed(4)}`);
  });

  // Verify that the correct answer (The spleen) is in the prediction set
  const correctInSet = result.predictionSet.includes('The spleen');
  const incorrectFiltered = !result.predictionSet.includes('The gall bladder') && !result.predictionSet.includes('The thyroid gland');

  if (correctInSet && incorrectFiltered) {
    console.log('\n✅ [PASS] Conformal predictor correctly included the true answer and pruned incorrect ones.');
  } else if (correctInSet) {
    console.log('\n⚠️ [WARN] Conformal predictor included the true answer, but did not prune all incorrect ones.');
  } else {
    console.log('\n❌ [FAIL] Conformal predictor failed to include the true answer in the coverage set.');
  }

  console.log('🏆 [TEST_CONFORMAL] Conformal test complete.');
}

runTest().catch(err => {
  console.error('❌ [TEST_CONFORMAL] Test failed:', err);
  process.exit(1);
});
