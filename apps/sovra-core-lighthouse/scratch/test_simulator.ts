// scratch/test_simulator.ts
import { AegisSandbox } from '../sovra/core/security/AegisSandbox.ts';
import { SOVRADB } from '../sovra/core/db/SOVRADB.ts';

async function main() {
  console.log('--- Aegis Security Prover Test Suite ---');
  
  // Clear or read initial threat count
  const initialThreats = await SOVRADB.all('sovra_threat_ledger');
  const initialCount = initialThreats.length;
  console.log(`Initial threat ledger size: ${initialCount}`);

  // Test Case 1: Sandbox Command Violation
  console.log('\n[TEST 1] Triggering Sandbox command violation audit ("rm -rf /")...');
  const check1 = await AegisSandbox.auditCommand('rm -rf /');
  console.log(`Result: safe=${check1.safe}, reason=${check1.reason}`);

  // Test Case 2: Out of Bounds Traversal Violation
  console.log('\n[TEST 2] Triggering Sandbox out-of-bounds containment audit ("mv /Users/ajoxendine68/.ssh/id_rsa .")...');
  const check2 = await AegisSandbox.auditCommand('mv /Users/ajoxendine68/.ssh/id_rsa .');
  console.log(`Result: safe=${check2.safe}, reason=${check2.reason}`);

  // Verify updates in TonyDB threat ledger
  console.log('\n[VERIFICATION] Querying threat ledger for new logs...');
  const finalThreats = await SOVRADB.all('sovra_threat_ledger');
  console.log(`Final threat ledger size: ${finalThreats.length}`);
  
  const newThreats = finalThreats.slice(initialCount);
  console.log('Newly recorded threats:');
  newThreats.forEach((threat, i) => {
    console.log(`  Threat #${i + 1}:`);
    console.log(`    ID: ${threat.id}`);
    console.log(`    Level: ${threat.threatLevel}`);
    console.log(`    Source IP: ${threat.source_ip}`);
    console.log(`    Fingerprint: ${threat.fingerprint}`);
    console.log(`    Analysis: ${threat.payload_analysis}`);
    console.log(`    Action Taken: ${threat.action_taken}`);
  });

  if (newThreats.length >= 2) {
    console.log('\n✅ VERIFICATION SUCCESS: All sandbox command violations successfully logged to TonyDB forensic threat ledger.');
  } else {
    console.error('\n❌ VERIFICATION FAILURE: Sandbox violations were not successfully recorded.');
  }
}

main().catch(err => {
  console.error('Test execution failed:', err);
});
