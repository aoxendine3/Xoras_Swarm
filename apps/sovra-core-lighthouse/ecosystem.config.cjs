const HOME = '/Users/ajoxendine68';
const CONSOLIDATED_DIR = `${HOME}/Documents/GitHub/Active/sovra-core-lighthouse`;

module.exports = {
  apps: [
    {
      name: 'LIVE_FIRE_AFFILIATE_ENGINE',
      script: `${CONSOLIDATED_DIR}/scripts/LiveFireAffiliateEngine.ts`,
      cwd: CONSOLIDATED_DIR,
      interpreter: 'npx',
      interpreter_args: 'tsx',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        MTLS_CERT: `${CONSOLIDATED_DIR}/.mtls/client.crt`,
        MTLS_KEY: `${CONSOLIDATED_DIR}/.mtls/client.key`,
        MTLS_CA: `${CONSOLIDATED_DIR}/.mtls/ca.crt`
      }
    },
    {
      name: 'LIQUIDITY_SENTINEL',
      script: `${CONSOLIDATED_DIR}/scripts/MAXX_LIQUIDITY_SENTINEL.ts`,
      cwd: CONSOLIDATED_DIR,
      interpreter: 'npx',
      interpreter_args: 'tsx',
      autorestart: false,
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        MTLS_CERT: `${CONSOLIDATED_DIR}/.mtls/client.crt`,
        MTLS_KEY: `${CONSOLIDATED_DIR}/.mtls/client.key`,
        MTLS_CA: `${CONSOLIDATED_DIR}/.mtls/ca.crt`
      }
    },
    {
      name: 'DATA_HARVESTER_NODE',
      script: `${CONSOLIDATED_DIR}/scripts/SovereignDataHarvester.ts`,
      cwd: CONSOLIDATED_DIR,
      interpreter: 'npx',
      interpreter_args: 'tsx',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production'
      }
    },
    {
      name: 'MTLS_REVERSE_PROXY',
      script: `${CONSOLIDATED_DIR}/scripts/start_mtls_proxy.cjs`,
      cwd: CONSOLIDATED_DIR,
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: 443
      }
    }
  ]
};
