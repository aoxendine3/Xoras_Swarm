// sandbox/run_core_harness.ts
import { generateFortressLock, verifyFortressLock } from './Fortress';
import { Brain } from './Brain';
import { Tools } from '../src/lib/core/Tools';
import { Runner } from '../src/lib/core/Runner';
import { GET } from '../src/app/api/track/route';
import fs from 'fs';
import path from 'path';

async function testFortress() {
  console.log('🛡️ [HARNESS] Running Fortress Calibration & Param Tests...');
  // 1. Test standard verification
  const { lock, ephemeralPubKey } = await generateFortressLock();
  const res = await verifyFortressLock(lock, ephemeralPubKey);
  if (!res.valid) {
    throw new Error(`Fortress lock verification failed: ${res.error}`);
  }
  console.log('✅ [HARNESS] Basic Fortress verify passed.');

  // 2. Test parameter substitution block
  const badJwk = btoa(JSON.stringify({ kty: 'EC', crv: 'P-256', x: '123', y: '456' }));
  const resBad = await verifyFortressLock(lock, badJwk);
  if (resBad.valid || resBad.error !== 'INVALID_KEY_PARAMETERS') {
    throw new Error(`Fortress failed to block invalid key parameters. Result: ${JSON.stringify(resBad)}`);
  }
  console.log('✅ [HARNESS] Parameter substitution block verified.');
}

async function testTrackRoute() {
  console.log('⚡ [HARNESS] Running Tracking Redirect Tests...');
  // 1. Valid redirect
  const validUrl = 'http://localhost/api/track?target=https%3A%2F%2Fcj.com%2Flink%2Fsnowflake-2001&handshake=SOVRA_SOVEREIGN&category=AFFILIATE_NODE&q=8k';
  const reqValid = new Request(validUrl, { headers: { 'user-agent': 'HarnessTest/1.0' } });
  const resValid = await GET(reqValid);
  if (resValid.status !== 302 || resValid.headers.get('location') !== 'https://cj.com/link/snowflake-2001') {
    throw new Error(`Redirect failed or returned wrong status: ${resValid.status}`);
  }
  console.log('✅ [HARNESS] Tracking redirect verified.');

  // 2. Open Redirect prevention
  const invalidUrl = 'http://localhost/api/track?target=https%3A%2F%2Fevilsite.com&handshake=SOVRA_SOVEREIGN';
  const reqInvalid = new Request(invalidUrl, { headers: { 'user-agent': 'HarnessTest/1.0' } });
  const resInvalid = await GET(reqInvalid);
  if (resInvalid.status !== 400) {
    throw new Error(`Open redirect not blocked correctly. Status: ${resInvalid.status}`);
  }
  console.log('✅ [HARNESS] Open redirect protection verified.');
}

async function testBrainLoop() {
  console.log('🧠 [HARNESS] Running Brain Self-Correction Loop Tests...');
  const tools = new Tools();
  const runner = new Runner(tools);
  const brain = new Brain();

  // Force first generation to be malformed
  let callCount = 0;
  (brain as any)._generatePlan = async () => {
    callCount++;
    return 'INVALID_PLAN: This lacks any valid tool name.';
  };

  const result = await brain.process({ intent: 'echo hello' }, tools, runner);
  if (!result || result.status !== 'completed') {
    throw new Error(`Brain self-correction failed to resolve malformed plan.`);
  }
  console.log('✅ [HARNESS] Brain self-correction verified.');
}

async function run() {
  console.log('🚀 Starting SOVRA Sovereign Unified Test Harness...');
  try {
    await testFortress();
    await testTrackRoute();
    await testBrainLoop();
    console.log('🎉 ALL CORE HARNESS TESTS PASSED CLEANLY.');
  } catch (e: any) {
    console.error('❌ HARNESS FAILURE:', e.message);
    process.exit(1);
  }
}

run();
