// Wrapper to execute SwarmMatrix using dynamic import (ESM)
(async () => {
  try {
    const { default: swarm } = await import('../intelligence_core/swarm_matrix.js');
    if (typeof swarm.runSwarmCycle !== 'function') {
      console.error('SwarmMatrix does not expose runSwarmCycle');
      return;
    }
    const result = await swarm.runSwarmCycle('Antigravity issues affecting infrastructure');
    console.log('SwarmMatrix RESULT:', JSON.stringify(result, null, 2));
  } catch (e) {
    console.error('Error executing SwarmMatrix:', e);
  }
})();
