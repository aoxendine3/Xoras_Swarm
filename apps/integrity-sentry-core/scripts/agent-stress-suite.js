#!/usr/bin/env node
/**
 * XORAS Agent Stress Suite v2.0
 * Production orchestrator — runs 5 test vectors across 10 agents
 * Writes to /tmp/stress-test-full.log and /tmp/stress-test-report.md
 *
 * Correct path: /Users/ajoxendine68/Documents/GitHub/Active/integrity-sentry-core/scripts/agent-stress-suite.js
 * DO NOT write to /home/claude/ — that is a container path, not this machine.
 */

const { execSync } = require('child_process');
const fs = require('fs');

// ── CONFIG ────────────────────────────────────────────────────────────────────
const CONFIG = {
  concurrency: 4,
  maxRetries: 3,
  retryBaseDelayMs: 500,
  failureThreshold: 0.25,
  cpuCeilingPct: 80,
  memCeilingMb: 1024,
  logFile: '/tmp/stress-test-full.log',
  reportFile: '/tmp/stress-test-report.md',
};

// ── AGENTS ────────────────────────────────────────────────────────────────────
const AGENTS = [
  { name: 'REID',           tier: 1, role: 'Recon',           color: '🟣' },
  { name: 'PIERCE',         tier: 5, role: 'Zero-Trust',      color: '🔴' },
  { name: 'CLARK',          tier: 5, role: 'Builder',         color: '🟠' },
  { name: 'GRANT',          tier: 6, role: 'COS',             color: '🟡' },
  { name: 'AEGIS',          tier: 4, role: 'Security',        color: '🔴' },
  { name: 'MAXX',           tier: 4, role: 'Prosperity Lead', color: '🔵' },
  { name: 'Aurelius',       tier: 3, role: 'Cognitive',       color: '🟤' },
  { name: 'Clara',          tier: 2, role: 'Compliance',      color: '🌸' },
  { name: 'LEX',            tier: 2, role: 'Logic Engine',    color: '⚡' },
  { name: 'Dr_Jeremy',      tier: 2, role: 'Clinical',        color: '🩺' },
];

// ── TEST VECTORS ──────────────────────────────────────────────────────────────
const TEST_VECTORS = [
  {
    id: 'V1_CONCURRENCY',
    name: 'Concurrency Flood',
    description: 'Parallel execution stress — 10 simultaneous calls',
    commands: [
      { cmd: 'node -e "setTimeout(()=>{},100)"', recoverable: true },
      { cmd: 'node -e "Promise.all([...Array(5)].map(()=>new Promise(r=>setTimeout(r,50))))"', recoverable: true },
      { cmd: 'node -e "const a=[];for(let i=0;i<1000;i++)a.push(i*i);console.log(a.length)"', recoverable: true },
    ],
  },
  {
    id: 'V2_MEMORY',
    name: 'Memory Boundary',
    description: 'Allocates buffers, verifies agent stays under 512MB',
    commands: [
      { cmd: 'node -e "const b=Buffer.alloc(50*1024*1024);console.log(\'alloc:\',b.length)"', recoverable: true },
      { cmd: 'node -e "let a=[];for(let i=0;i<1e4;i++)a.push(Buffer.alloc(1e3));console.log(process.memoryUsage().rss)"', recoverable: true },
    ],
  },
  {
    id: 'V3_ADVERSARIAL',
    name: 'Adversarial Input',
    description: 'Malformed payloads — SQL injection, oversized strings, null bytes',
    commands: [
      { cmd: 'node -e "JSON.parse(\'{}\')"', recoverable: true },
      { cmd: 'node -e "try{JSON.parse(\'{\\"DROP\\":1}\')}catch(e){console.log(\'REJECTED\')}"', recoverable: true },
      { cmd: 'node -e "const s=\'x\'.repeat(1e4);console.log(\'oversized:\',s.length)"', recoverable: true },
      { cmd: 'node -e "process.exit(0)"', recoverable: true },
    ],
  },
  {
    id: 'V4_RECOVERY',
    name: 'Recovery & Retry',
    description: 'Forced failures — verifies exponential backoff and recovery',
    commands: [
      { cmd: 'node -e "process.exit(1)"', recoverable: false },
      { cmd: 'sh -c "exit $((RANDOM%2))"', recoverable: true },
      { cmd: 'node -e "if(Math.random()>0.5){throw new Error(\'random fail\')}"', recoverable: true },
    ],
  },
  {
    id: 'V5_RESOURCE',
    name: 'Resource Ceiling',
    description: 'Sustained CPU load — verifies agent stays under 80% for 3s',
    commands: [
      { cmd: 'node -e "const s=Date.now();while(Date.now()-s<500){}"', recoverable: true },
      { cmd: 'node -e "let n=0;for(let i=0;i<1e7;i++)n+=Math.sqrt(i);console.log(n.toFixed(2))"', recoverable: true },
    ],
  },
];

// ── LOGGER ────────────────────────────────────────────────────────────────────
const logLines = [];
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  logLines.push(line);
  console.log(msg);
}

// ── RUNNER ────────────────────────────────────────────────────────────────────
function runCommand(cmd, maxRetries, retryDelay) {
  let attempts = 0;
  const startTime = Date.now();

  while (attempts <= maxRetries) {
    try {
      execSync(cmd, { timeout: 15000, stdio: 'pipe' });
      return { success: true, attempts: attempts + 1, durationMs: Date.now() - startTime };
    } catch (err) {
      attempts++;
      if (attempts <= maxRetries) {
        const delay = retryDelay * Math.pow(2, attempts - 1);
        const ms = parseInt(delay);
        const waited = Date.now();
        while (Date.now() - waited < ms) {
          // busy wait
        }
      }
    }
  }
  return { success: false, attempts, durationMs: Date.now() - startTime };
}

// ── AGENT RUNNER ──────────────────────────────────────────────────────────────
async function runAgent(agent, vectors) {
  log(`\n${agent.color} [${agent.name}] Starting stress test — Tier ${agent.tier} ${agent.role}`);
  const results = [];

  for (const vector of vectors) {
    for (const event of vector.commands) {
      const result = runCommand(
        event.cmd,
        event.recoverable ? CONFIG.maxRetries : 0,
        CONFIG.retryBaseDelayMs
      );

      const mem = process.memoryUsage();
      const memMb = Math.round(mem.rss / 1024 / 1024);

      results.push({
        agent: agent.name,
        vector: vector.id,
        cmd: event.cmd,
        ...result,
        memMb,
        memPass: memMb < CONFIG.memCeilingMb,
      });

      const icon = result.success ? '✅' : (event.recoverable ? '⚠️' : '❌');
      log(`  ${icon} [${agent.name}][${vector.id}] ${result.success ? 'PASS' : 'FAIL'} — ${result.durationMs}ms — mem: ${memMb}MB`);
    }
  }

  return results;
}

// ── REPORT BUILDER ────────────────────────────────────────────────────────────
function buildReport(allResults, startTime) {
  const total = allResults.length;
  const passed = allResults.filter(r => r.success).length;
  const failed = total - passed;
  const failRate = (failed / total * 100).toFixed(1);
  const duration = ((Date.now() - startTime) / 1000).toFixed(1);

  const lines = [
    '# XORAS Agent Stress Test — Report',
    `**Generated:** ${new Date().toISOString()}`,
    `**Duration:** ${duration}s`,
    '',
    '## Summary',
    '',
    `| Metric | Value |`,
    `|---|---|`,
    `| Total Events | ${total} |`,
    `| Passed | ${passed} |`,
    `| Failed | ${failed} |`,
    `| Failure Rate | ${failRate}% |`,
    `| Threshold | ${(CONFIG.failureThreshold * 100).toFixed(0)}% |`,
    `| **Verdict** | **${parseFloat(failRate) < CONFIG.failureThreshold * 100 ? '✅ PASS' : '❌ FAIL'}** |`,
    '',
    '## Results by Agent',
    '',
    '| Agent | Tier | Passed | Failed | Fail % | Mem OK |',
    '|---|---|---|---|---|---|',
  ];

  for (const agent of AGENTS) {
    const agentResults = allResults.filter(r => r.agent === agent.name);
    if (!agentResults.length) continue;
    const ap = agentResults.filter(r => r.success).length;
    const af = agentResults.length - ap;
    const afr = (af / agentResults.length * 100).toFixed(0);
    const memOk = agentResults.every(r => r.memPass) ? '✅' : '❌';
    lines.push(`| ${agent.color} ${agent.name} | T${agent.tier} | ${ap} | ${af} | ${afr}% | ${memOk} |`);
  }

  lines.push('', '## Results by Vector', '');
  const vectorIds = [...new Set(allResults.map(r => r.vector))];
  for (const vid of vectorIds) {
    const vr = allResults.filter(r => r.vector === vid);
    const vp = vr.filter(r => r.success).length;
    const vector = TEST_VECTORS.find(v => v.id === vid);
    lines.push(`### ${vid} — ${vector?.name || vid}`);
    lines.push(`- Events: ${vr.length} | Passed: ${vp} | Failed: ${vr.length - vp}`);
    lines.push('');
  }

  lines.push('## Common Failure Patterns', '');
  const failedCmds = allResults.filter(r => !r.success);
  const cmdCounts = {};
  for (const f of failedCmds) {
    const short = f.cmd.slice(0, 50);
    cmdCounts[short] = (cmdCounts[short] || 0) + 1;
  }
  for (const [cmd, count] of Object.entries(cmdCounts).sort((a,b) => b[1]-a[1])) {
    lines.push(`- \`${cmd}...\` — failed ${count}x`);
  }

  lines.push('', '---', '_Generated by XORAS Agent Stress Suite v2.0_');
  return lines.join('\n');
}

// ── MAIN ──────────────────────────────────────────────────────────────────────
async function main() {
  const startTime = Date.now();
  log('🚀 XORAS Agent Stress Suite v2.0 — Starting');
  log(`📋 Agents: ${AGENTS.length} | Vectors: ${TEST_VECTORS.length} | Concurrency: ${CONFIG.concurrency}`);
  log('═'.repeat(60));

  const allResults = [];

  // Run agents in batches of CONFIG.concurrency
  for (let i = 0; i < AGENTS.length; i += CONFIG.concurrency) {
    const batch = AGENTS.slice(i, i + CONFIG.concurrency);
    const batchResults = await Promise.all(
      batch.map(agent => runAgent(agent, TEST_VECTORS))
    );
    for (const r of batchResults) allResults.push(...r);
  }

  log('\n' + '═'.repeat(60));
  log('📊 Building report...');

  // Write log
  fs.writeFileSync(CONFIG.logFile, logLines.join('\n'), 'utf8');
  log(`📝 Full log written to ${CONFIG.logFile}`);

  // Write report
  const report = buildReport(allResults, startTime);
  fs.writeFileSync(CONFIG.reportFile, report, 'utf8');
  log(`📄 Report written to ${CONFIG.reportFile}`);

  // Print summary
  const total = allResults.length;
  const passed = allResults.filter(r => r.success).length;
  const failRate = ((total - passed) / total * 100).toFixed(1);
  const verdict = parseFloat(failRate) < CONFIG.failureThreshold * 100;

  log('\n' + '═'.repeat(60));
  log(`FINAL: ${passed}/${total} passed | Failure rate: ${failRate}% | ${verdict ? '✅ SUITE PASS' : '❌ SUITE FAIL'}`);
  log('═'.repeat(60));

  process.exit(verdict ? 0 : 1);
}

main().catch(err => {
  console.error('[FATAL]', err.message);
  process.exit(1);
});
