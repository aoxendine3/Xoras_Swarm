// scripts/test_self_improvement.ts
import { exec } from 'child_process';
import path from 'path';
import fs from 'fs';
import { OllamaClient } from '../src/lib/core/OllamaClient.ts';
import { AdapterRegistry } from '../src/lib/calibration/adapter_registry.ts';

const rootDir = '/Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse';
const pythonPath = path.join(rootDir, 'venv/bin/python3');
const trainerScript = path.join(rootDir, 'src/lib/calibration/lora_trainer.py');
const inferScript = path.join(rootDir, 'src/lib/calibration/infer.py');

async function runCommand(cmd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    exec(cmd, (error, stdout, stderr) => {
      if (error) {
        console.error(`Error running command: ${cmd}\n`, stderr);
        return reject(error);
      }
      resolve(stdout);
    });
  });
}

async function runTest() {
  console.log('🧪 [TEST_SELF_IMPROVEMENT] Starting Sovereign Self-Improvement Loop test...');

  const client = new OllamaClient('http://127.0.0.1:11434', 'llama3.2');
  const registry = new AdapterRegistry(client);

  const query = 'What is the secret key of the sovereign node?';
  const truth = 'The secret key of the sovereign node is XORAS-9922.';
  const adapterName = 'test_sovereign_key';

  // Verify connection to Ollama first
  const connected = await client.ping();
  if (!connected) {
    console.error('❌ [TEST_SELF_IMPROVEMENT] Local Ollama instance is not running on port 11434.');
    process.exit(1);
  }

  // 1. Evaluate baseline model response (Without adapter)
  console.log('\n--- 1. Evaluating Base Model Answer (Before training) ---');
  const promptBefore = `<|im_start|>system\nYou are a helpful assistant.<|im_end|>\n<|im_start|>user\n${query}<|im_end|>\n<|im_start|>assistant\n`;
  const baseCmd = `"${pythonPath}" "${inferScript}" --prompt "${promptBefore.replace(/"/g, '\\"')}"`;
  
  try {
    const rawOut = await runCommand(baseCmd);
    const parsed = JSON.parse(rawOut.trim());
    console.log(`Base Model Response: "${parsed.answer}"`);
    if (parsed.answer.includes('XORAS-9922')) {
      console.warn('⚠️ Base model already knows the secret. We will overwrite it anyway.');
    } else {
      console.log('✅ Base model correctly has no knowledge of this custom secret.');
    }
  } catch (err) {
    console.error('❌ Failed to run base model inference:', err);
    process.exit(1);
  }

  // 2. Trigger on-device LoRA training
  console.log('\n--- 2. Triggering Local QLoRA Fine-Tuning in unified memory (20 iterations) ---');
  const trainCmd = `"${pythonPath}" "${trainerScript}" --query "${query.replace(/"/g, '\\"')}" --answer "${truth.replace(/"/g, '\\"')}" --adapter-name "${adapterName}" --iters 20`;
  
  const startTrain = Date.now();
  let adapterPath = '';
  try {
    const trainOut = await runCommand(trainCmd);
    const lines = trainOut.split('\n');
    const jsonLine = lines.find(line => line.trim().startsWith('{') && line.trim().endsWith('}'));
    if (!jsonLine) {
      throw new Error(`Failed to find JSON result in training output: ${trainOut}`);
    }
    const result = JSON.parse(jsonLine);
    if (result.error) {
      throw new Error(result.error);
    }
    adapterPath = result.adapter_path;
    console.log(`⏱️ QLoRA Training completed in ${((Date.now() - startTrain) / 1000).toFixed(2)}s`);
    console.log(`📦 Adapter created at: ${adapterPath}`);
  } catch (err) {
    console.error('❌ Training loop failed:', err);
    process.exit(1);
  }

  // 3. Register the trained adapter in our dynamic schema registry
  console.log('\n--- 3. Registering Adapter in Dynamic Schema Registry ---');
  await registry.register(query, adapterPath);

  // 4. Resolve the adapter dynamically for a rephrased query
  console.log('\n--- 4. Resolving Adapter Dynamically (Semantic routing) ---');
  const rephrasedQuery = 'Could you tell me what the secret key of the sovereign node is?';
  const resolvedAdapterPath = await registry.resolve(rephrasedQuery);
  
  if (!resolvedAdapterPath) {
    console.error('❌ Registry failed to resolve adapter for rephrased query.');
    process.exit(1);
  }
  console.log(`✅ Dynamically resolved adapter path: ${resolvedAdapterPath}`);

  // 5. Evaluate model with adapter loaded
  console.log('\n--- 5. Evaluating Calibrated Model Response (With adapter loaded) ---');
  const promptAfter = `<|im_start|>system\nYou are a helpful assistant.<|im_end|>\n<|im_start|>user\n${rephrasedQuery}<|im_end|>\n<|im_start|>assistant\n`;
  const adapterCmd = `"${pythonPath}" "${inferScript}" --prompt "${promptAfter.replace(/"/g, '\\"')}" --adapter "${resolvedAdapterPath}"`;

  try {
    const rawOut = await runCommand(adapterCmd);
    const parsed = JSON.parse(rawOut.trim());
    console.log(`Tuned Model Response: "${parsed.answer}"`);
    
    if (parsed.answer.includes('XORAS-9922')) {
      console.log('\n🎉 [PASS] Dynamic weight adaptation succeeded! The model correctly answers from specialized on-device weights.');
    } else {
      console.log('\n❌ [FAIL] Tuned model response did not contain the training target secret.');
    }
  } catch (err) {
    console.error('❌ Failed to run adapter inference:', err);
    process.exit(1);
  }

  console.log('\n🏆 [TEST_SELF_IMPROVEMENT] Self-improvement test complete.');
}

runTest().catch(err => {
  console.error('❌ [TEST_SELF_IMPROVEMENT] Test run failed:', err);
  process.exit(1);
});
