import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';

(async () => {
  console.log("Launching headless browser to record remote work walkthrough...");
  
  const videoDir = path.resolve(process.cwd(), 'walkthrough_videos');
  if (!fs.existsSync(videoDir)) {
    fs.mkdirSync(videoDir);
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    recordVideo: {
      dir: videoDir,
      size: { width: 1280, height: 720 }
    },
    viewport: { width: 1280, height: 720 }
  });

  const page = await context.newPage();

  // 1. Visit Remote Work Gear
  console.log("Navigating to Remote Work Gear Storefront...");
  await page.goto('http://localhost:3000/affiliate/en/remote-work-gear');
  await page.waitForTimeout(4000);

  // Click DEPLOY NODE on first item (Logitech Mouse)
  console.log("Deploying Logitech MX Master 3S...");
  await page.locator('button:has-text("DEPLOY NODE")').first().click();
  await page.waitForTimeout(4000);

  // 2. Visit Luxury Ergonomics
  console.log("Navigating to Luxury Ergonomics page...");
  await page.goto('http://localhost:3000/affiliate/luxury-remote-ergonomics');
  await page.waitForTimeout(4000);

  // Click DEPLOY NODE on Herman Miller Aeron Chair
  console.log("Deploying Herman Miller Aeron Chair...");
  await page.locator('button:has-text("DEPLOY NODE")').first().click();
  await page.waitForTimeout(4000);

  console.log("Recording complete. Closing browser...");
  await context.close();
  await browser.close();

  // Find the generated video file and rename it
  const files = fs.readdirSync(videoDir);
  const videoFile = files.find(f => f.endsWith('.webm'));
  if (videoFile) {
    const oldPath = path.join(videoDir, videoFile);
    const newPath = path.join(videoDir, 'remote_work_walkthrough.webm');
    fs.renameSync(oldPath, newPath);
    console.log("Walkthrough video successfully saved to: " + newPath);
  } else {
    console.log("Walkthrough saved to directory: " + videoDir);
  }
})();
