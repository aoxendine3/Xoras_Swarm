import fs from 'fs';
import path from 'path';

const GITHUB_DIR = '/Users/ajoxendine68/Documents/GitHub';

const categories = {
  Active: [
    'sovra-core-lighthouse',
    'env-integrity-sentry',
    'integrity-sentry-core'
  ],
  Utilities: [
    'XORAS_MCP_SERVER',
    'xoras-fix-bridge',
    'xoras-oversight',
    'xoras-proving-ground'
  ],
  Research: [
    'AntiGravity',
    'integrated_swarm',
    'next-route-audit',
    'vanguard-development',
    'weather-dashboard-enterprise',
    'aoxendine3',
    'arthur',
    'my_projects',
    'sovereign-brain'
  ],
  Assets: [
    'weather_dashboard.html',
    'weather_dashboard_mockup.png'
  ]
};

// Create target category folders
for (const cat of Object.keys(categories)) {
  const catPath = path.join(GITHUB_DIR, cat);
  if (!fs.existsSync(catPath)) {
    console.log(`Creating directory: ${catPath}`);
    fs.mkdirSync(catPath, { recursive: true });
  }
}

// Move files/folders into categories
for (const [cat, items] of Object.entries(categories)) {
  for (const item of items) {
    const src = path.join(GITHUB_DIR, item);
    const dest = path.join(GITHUB_DIR, cat, item);
    if (fs.existsSync(src)) {
      console.log(`Moving ${item} -> ${cat}/`);
      try {
        fs.renameSync(src, dest);
        console.log(`Successfully moved ${item}`);
      } catch (err) {
        console.error(`Error moving ${item}:`, err);
      }
    } else {
      console.log(`Source ${src} does not exist.`);
    }
  }
}
