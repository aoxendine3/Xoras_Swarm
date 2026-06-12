// scripts/test_lockdown.ts
import { SOVRADB } from '../sovra/core/db/SOVRADB.ts';
import { Brain } from '../src/lib/brain/Brain.ts';
import { Tools } from '../src/lib/core/Tools.ts';
import { Runner } from '../src/lib/core/Runner.ts';

async function runTest() {
  console.log('🧪 [TEST_LOCKDOWN] Initializing Aegis Lockdown integration test...');

  const brain = new Brain();
  const tools = new Tools();
  const runner = new Runner(tools);

  // Initialize DB instance
  await SOVRADB.getInstance();

  // Ensure starting state is false
  await SOVRADB.setLockdownState(false);
  let isActive = await SOVRADB.isLockdownActive();
  console.log(`Initial Lockdown State: ${isActive ? 'ACTIVE' : 'INACTIVE'} (Expected: INACTIVE)`);
  if (isActive) {
    console.error('❌ Expected starting state to be inactive.');
    process.exit(1);
  }

  // 1. ENGAGE LOCKDOWN
  console.log('\n--- 1. Engaging Containment Lockdown ---');
  await SOVRADB.setLockdownState(true);
  isActive = await SOVRADB.isLockdownActive();
  console.log(`Lockdown State after toggle: ${isActive ? 'ACTIVE' : 'INACTIVE'} (Expected: ACTIVE)`);
  if (!isActive) {
    console.error('❌ Failed to toggle lockdown state to true.');
    process.exit(1);
  }

  // 2. RUN BRAIN PROCESS WHILE LOCKED
  console.log('\n--- 2. Attempting Brain process execution while locked ---');
  const result = await brain.process({ intent: 'ping node' }, tools, runner);
  console.log('Process Output:', result);
  
  if (result && result.status === 'refused' && result.lockdown === true) {
    console.log('✅ [PASS] Brain successfully intercepted query and returned lockdown refusal.');
  } else {
    console.error('❌ [FAIL] Brain failed to intercept request during lockdown.');
    // Cleanup state before exiting
    await SOVRADB.setLockdownState(false);
    process.exit(1);
  }

  // 3. RELEASE LOCKDOWN
  console.log('\n--- 3. Lifting Containment Lockdown ---');
  await SOVRADB.setLockdownState(false);
  isActive = await SOVRADB.isLockdownActive();
  console.log(`Lockdown State after untoggle: ${isActive ? 'ACTIVE' : 'INACTIVE'} (Expected: INACTIVE)`);
  if (isActive) {
    console.error('❌ Failed to toggle lockdown state to false.');
    process.exit(1);
  }

  console.log('\n🏆 [TEST_LOCKDOWN] Aegis Lockdown integration test passed.');
}

runTest().catch(err => {
  console.error('❌ [TEST_LOCKDOWN] Test failed:', err);
  SOVRADB.setLockdownState(false).catch(() => {});
  process.exit(1);
});
