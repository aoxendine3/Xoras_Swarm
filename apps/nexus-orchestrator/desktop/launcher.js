const { spawn } = require('child_process');
const path = require('path');
const net = require('net');

const BACKEND_DIR = path.resolve(__dirname, '../backend');
const ORION_DIR = path.resolve(__dirname, '../../integrity-sentry-core');

let backendProcess = null;
let orionProcess = null;

function isPortActive(port) {
  return new Promise((resolve) => {
    const server = net.createServer()
      .once('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          resolve(true);
        } else {
          resolve(false);
        }
      })
      .once('listening', () => {
        server.close();
        resolve(false);
      });
    server.listen(port, '127.0.0.1');
  });
}

async function startBackend() {
  const active = await isPortActive(8000);
  if (active) {
    console.log('Backend is already running on port 8000.');
    return;
  }

  console.log('Starting Python FastAPI backend...');
  const venvPython = path.join(BACKEND_DIR, 'venv/bin/python');
  
  backendProcess = spawn(venvPython, ['-m', 'uvicorn', 'server:app', '--host', '127.0.0.1', '--port', '8000'], {
    cwd: BACKEND_DIR,
    stdio: 'inherit',
    env: { ...process.env, PYTHONUNBUFFERED: '1' }
  });

  backendProcess.on('error', (err) => {
    console.error('Failed to start backend process:', err);
  });
}

async function startOrionDaemon() {
  console.log('Starting Orion Sentinel daemon...');
  
  orionProcess = spawn('node', ['orion_daemon.js'], {
    cwd: ORION_DIR,
    stdio: 'inherit'
  });

  orionProcess.on('error', (err) => {
    console.error('Failed to start Orion daemon:', err);
  });
}

function stopAll() {
  console.log('Stopping all background processes...');
  if (backendProcess) {
    backendProcess.kill('SIGTERM');
    backendProcess = null;
  }
  if (orionProcess) {
    orionProcess.kill('SIGTERM');
    orionProcess = null;
  }
}

module.exports = {
  startBackend,
  startOrionDaemon,
  stopAll,
  isPortActive
};
