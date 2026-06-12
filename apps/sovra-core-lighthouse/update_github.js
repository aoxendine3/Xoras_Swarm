import { execSync } from 'child_process';

const repos = [
  {
    name: 'aoxendine3/sovra-core-lighthouse',
    desc: 'Institutional Command Core for SOVRA Sovereign Enterprise LLC—orchestrating multi-agent swarms with secure mTLS reverse-proxies.',
    topics: 'agent-swarm,typescript,mtls,docker-compose'
  },
  {
    name: 'aoxendine3/xoras',
    desc: 'The Master Outbound Engine for SOVRA—governing autonomous outreach pipelines, PR sniper, queue management, and transaction ledgering.',
    topics: 'revops,outreach,pipeline,sqlite,automation'
  },
  {
    name: 'aoxendine3/xoras-sentry',
    desc: 'The Next.js 15 & AST Secret Sentry. Traps dynamic parameter access and environmental secret leakage in pre-commit hooks.',
    topics: 'nextjs,ast-parsing,secret-sentry,pre-commit'
  },
  {
    name: 'aoxendine3/integrity-sentry-core',
    desc: 'The Obsidian Gold Command Center UI. Visualizes relational metrics, ledger flows, and deal pipelines from SQLite.',
    topics: 'dashboard,react,sqlite,visualization'
  },
  {
    name: 'aoxendine3/Resume',
    desc: 'Autonomous Job Search System featuring application tracking and RAG + Thompson Sampling RLHF pipelines.',
    topics: 'job-search,rag,thompson-sampling,rlhf'
  }
];

for (const r of repos) {
  try {
    console.log(`Updating metadata for ${r.name}...`);
    // Run gh command
    execSync(`gh repo edit ${r.name} --description "${r.desc}" --add-topic "${r.topics}"`, { stdio: 'inherit' });
    console.log(`Successfully updated ${r.name}`);
  } catch (err) {
    console.error(`Failed to update ${r.name}:`, err.message);
  }
}
