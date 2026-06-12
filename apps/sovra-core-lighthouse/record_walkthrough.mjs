import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';

(async () => {
  console.log("Launching headless browser to record customer walkthrough...");
  
  const videoDir = path.resolve(process.cwd(), 'walkthrough_videos');
  if (!fs.existsSync(videoDir)) {
    fs.mkdirSync(videoDir);
  }

  const browser = await chromium.launch();
  const context = await browser.newContext({
    recordVideo: {
      dir: videoDir,
      size: { width: 1920, height: 1080 }
    },
    viewport: { width: 1920, height: 1080 }
  });

  const page = await context.newPage();

  console.log("Navigating to Sub-Sentry...");
  await page.goto('http://localhost:3001/apps/sub-sentry');
  
  // Wait for the UI to settle
  await page.waitForTimeout(2000);

  console.log("Initiating Deep Scan...");
  await page.locator('button:has-text("Initiate Deep Scan")').click();
  
  // Wait for the simulated scan to finish and UI to render
  await page.waitForTimeout(3500);

  console.log("Terminating subscription...");
  // Find the first terminate button and click it
  await page.locator('button:has-text("TERMINATE")').first().click();

  // Wait for termination to process
  await page.waitForTimeout(4000);

  console.log("Recording complete. Closing browser...");
  await context.close();
  await browser.close();
  
  console.log("Walkthrough saved to: " + videoDir);
})();
