// scratch/test_swarms.ts
import { SwarmOrchestrator } from '../src/lib/agents/SwarmOrchestrator.ts';
import { AgentFactory } from '../src/lib/agents/AgentFactory.ts';

async function main() {
  console.log('--- Testing Swarms: Game & Trading Node Verification ---');

  // Test 1: AgentFactory Spawning Financial / Game Personas
  console.log('\n[TEST 1] Testing AgentFactory Spawn for APEX-001, AEGIS-001, TITAN-001, BLOOM-001...');
  try {
    const apex = AgentFactory.spawn('APEX-001');
    const aegis = AgentFactory.spawn('AEGIS-001');
    const titan = AgentFactory.spawn('TITAN-001');
    const bloom = AgentFactory.spawn('BLOOM-001');
    console.log(`Spawn Success! Nodes spawn correctly.`);
    console.log(`  APEX-001 Role: ${apex.persona.role}`);
    console.log(`  AEGIS-001 Role: ${aegis.persona.role}`);
    console.log(`  TITAN-001 Role: ${titan.persona.role}`);
    console.log(`  BLOOM-001 Role: ${bloom.persona.role}`);
  } catch (err: any) {
    console.error('Failed to spawn specialist agents:', err.message);
    process.exit(1);
  }

  // Test 2: Simulating Game Companion Deliberations
  console.log('\n[TEST 2] Simulating Game Companion Deliberations...');
  try {
    const gameContext = `Player: Jeremy, HP: 98, Level: 1, XP: 0, Gold: 50, Event: GAME_STARTED`;
    const aegis = AgentFactory.spawn('AEGIS-001');
    const bloom = AgentFactory.spawn('BLOOM-001');

    console.log('Pulsing Aegis-001 for anti-cheat audit on start...');
    const aegisThought = await aegis.deliberate(gameContext, "Provide a 1-sentence security and anti-cheat audit. Confirm state integrity and hash signature lock.");
    console.log(`  AEGIS-001 Thought: "${aegisThought}"`);

    console.log('Pulsing Bloom-001 for narrative lore description...');
    const bloomThought = await bloom.deliberate(gameContext, "Provide a 1-sentence atmospheric narrator lore quote detailing this event inside the dark cavern keep.");
    console.log(`  BLOOM-001 Thought: "${bloomThought}"`);
  } catch (err: any) {
    console.error('Failed game companion deliberation test:', err.message);
    process.exit(1);
  }

  // Test 3: Running SwarmOrchestrator for Trading Node Consensus
  console.log('\n[TEST 3] Running SwarmOrchestrator Consensus for Trading Node (Parallel Debate Mode)...');
  try {
    const swarm = new SwarmOrchestrator();
    const result = await swarm.orchestrate(
      "Optimize local ledger positioning and balance liquidity reserves.",
      ['APEX-001', 'AEGIS-001', 'TITAN-001']
    );
    console.log('Consensus Plan Strategy Generated Successfully:');
    console.log(`  Strategy: "${result.consensusPlan}"`);
    console.log(`  Participating Nodes: ${result.participatingNodes.join(', ')}`);
  } catch (err: any) {
    console.error('Failed SwarmOrchestrator consensus test:', err.message);
    process.exit(1);
  }

  console.log('\n✅ ALL SWARM SYSTEM CHECKS COMPLETED SUCCESSFULLY.');
}

main().catch(err => {
  console.error('Unified Swarms Verification Failed:', err);
  process.exit(1);
});
