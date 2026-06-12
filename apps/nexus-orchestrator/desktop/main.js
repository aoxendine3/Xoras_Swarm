const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { startBackend, startOrionDaemon, stopAll, isPortActive } = require('./launcher');

// Load environment variables
require('dotenv').config({ path: path.join(__dirname, '../backend/.env') });

let mainWindow = null;
let staticServer = null;

function startStaticServer(staticDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      // Safe path resolution to prevent directory traversal
      let filePath = path.join(staticDir, req.url.split('?')[0]);
      if (filePath.endsWith(path.sep) || req.url === '/') {
        filePath = path.join(filePath, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon',
        '.woff': 'font/woff',
        '.woff2': 'font/woff2',
        '.ttf': 'font/ttf',
      };

      const contentType = mimeTypes[ext] || 'application/octet-stream';

      fs.readFile(filePath, (err, content) => {
        if (err) {
          if (err.code === 'ENOENT') {
            // Serve index.html for SPA routing fallback (standard Expo router)
            fs.readFile(path.join(staticDir, 'index.html'), (errIndex, contentIndex) => {
              if (errIndex) {
                res.writeHead(404);
                res.end('Not Found');
              } else {
                res.writeHead(200, { 'Content-Type': 'text/html' });
                res.end(contentIndex, 'utf-8');
              }
            });
          } else {
            res.writeHead(500);
            res.end(`Server Error: ${err.code}`);
          }
        } else {
          res.writeHead(200, { 'Content-Type': contentType });
          res.end(content, 'utf-8');
        }
      });
    });

    // Listen on a random free port assigned by the OS
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      console.log(`Local static server serving ${staticDir} on http://127.0.0.1:${port}`);
      resolve({ port, server });
    });
  });
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 850,
    titleBarStyle: 'hiddenInset', // beautiful macOS native titlebar
    backgroundColor: '#090A0A',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  const isDev = process.env.NODE_ENV === 'development';
  const staticDir = path.resolve(__dirname, '../frontend/dist');

  if (isDev) {
    mainWindow.loadURL('http://localhost:8081');
    mainWindow.webContents.openDevTools();
  } else if (fs.existsSync(path.join(staticDir, 'index.html'))) {
    // Start local static server to host built frontend assets
    const serverInfo = await startStaticServer(staticDir);
    staticServer = serverInfo.server;
    mainWindow.loadURL(`http://127.0.0.1:${serverInfo.port}`);
  } else {
    // Fallback if not compiled yet
    console.log('Static dist/index.html not found, falling back to Metro dev server on port 8081.');
    mainWindow.loadURL('http://localhost:8081');
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (staticServer) {
      staticServer.close();
      staticServer = null;
    }
  });
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForBackend(port, maxAttempts = 30) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const active = await isPortActive(port);
    if (active) {
      return true;
    }
    await delay(500);
  }
  return false;
}

app.whenReady().then(async () => {
  // Start backend services
  await startBackend();
  await startOrionDaemon();

  // Wait for port 8000 to be active
  console.log('Waiting for backend server to spin up...');
  const backendReady = await waitForBackend(8000);
  if (!backendReady) {
    console.error('Backend server failed to start in time.');
  }

  await createWindow();

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  stopAll();
  if (staticServer) {
    staticServer.close();
    staticServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  stopAll();
  if (staticServer) {
    staticServer.close();
    staticServer = null;
  }
});
