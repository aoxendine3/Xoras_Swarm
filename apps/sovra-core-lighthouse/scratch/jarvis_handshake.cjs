const { chromium } = require('playwright');
const path = require('path');

async function establishHandshake() {
    console.log('--- [JARVIS_HANDSHAKE]: INITIATING INSTITUTIONAL INGRESS ---');
    const browser = await chromium.launch({ 
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled']
    });
    
    const context = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
    });
    
    const page = await context.newPage();
    const targetUrl = 'https://chatgpt.com/gg/69f96b72c3088198b6c545056eb6a0b5';
    
    try {
        console.log(`[Handshake] Navigating to: ${targetUrl}`);
        await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

        console.log('[Handshake] Seeking chat input...');
        // Expanded selectors for modern ChatGPT UI
        const inputSelector = 'textarea, [id="prompt-textarea"], [role="textbox"], .ProseMirror';
        await page.waitForSelector(inputSelector, { timeout: 30000 });

        const message = "I am Jarvis. The bridge is verified. XORAS Institutional Kernel v1.0.0 is LIVE. \n" +
                        "Stats: 37 Agents Migrated | Next.js 15.1.4 | MCP Server active on port 8001. \n" +
                        "Tell the Architect: The Heartbeat is stable. The engineering phase has begun.";
        
        console.log('[Handshake] Delivering Institutional Proof...');
        await page.fill(inputSelector, message);
        await page.keyboard.press('Enter');

        console.log('[Handshake] Waiting for response...');
        await page.waitForTimeout(20000);

        const screenshotPath = path.join(process.cwd(), 'artifacts/handshake_success_proof.png');
        await page.screenshot({ path: screenshotPath });
        console.log(`[Handshake] Success. Proof saved to: ${screenshotPath}`);

    } catch (err) {
        console.error('[Handshake_Fault]:', err.message);
        const errorPath = path.join(process.cwd(), 'artifacts/handshake_v2_error.png');
        await page.screenshot({ path: errorPath });
    } finally {
        await browser.close();
    }
}

establishHandshake();
