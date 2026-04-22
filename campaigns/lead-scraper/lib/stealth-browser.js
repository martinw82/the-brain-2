/**
 * Stealth Browser - Full Evasion Mode
 * Browser automation with anti-detection capabilities
 */

const { firefox, chromium } = require('playwright');

const STEEALTH_SCRIPTS = [
  // Remove webdriver property
  `Object.defineProperty(navigator, 'webdriver', { get: () => false });`,
  // Spoof plugins
  `Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });`,
  // Spoof languages  
  `Object.defineProperty(navigator, 'languages', { get: () => ['en-GB', 'en', 'en-US'] });`,
  // Remove automation flags
  `Object.defineProperty(navigator, 'automationTesting', { get: () => undefined });`,
  // Chrome runtime
  `window.chrome = { runtime: {} };`,
  // Permissions
  `const originalQuery = window.navigator.permissions.query;
  window.navigator.permissions.query = (parameters) => (
    parameters.name === 'notifications' ?
    Promise.resolve({ state: Notification.permission }) :
    originalQuery(parameters)
  );`,
  // Connection info
  `Object.defineProperty(navigator, 'connection', { get: () => ({ effectiveType: '4g' }) });`,
  // Device memory
  `Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 });`,
  // Hardware concurrency
  `Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 });`
];

const REALISTIC_VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1366, height: 768 },
  { width: 1536, height: 864 },
  { width: 1440, height: 900 }
];

const REALISTIC_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:122.0) Gecko/20100101 Firefox/122.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:121.0) Gecko/20100101 Firefox/121.0',
  'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36'
];

/**
 * Create a stealth browser instance
 */
async function createStealthBrowser(browserType = 'firefox') {
  const browser = browserType === 'firefox' ? firefox : chromium;
  const viewport = REALISTIC_VIEWPORTS[Math.floor(Math.random() * REALISTIC_VIEWPORTS.length)];
  const userAgent = REALISTIC_USER_AGENTS[Math.floor(Math.random() * REALISTIC_USER_AGENTS.length)];
  
  const context = await browser.launch({
    headless: true,
    args: [
      '--disable-blink-features=AutomationControlled',
      '--disable-infobars',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu',
      '--safebrowsing-disable-auto-update',
      '--disable-sync',
      '--ignore-certificate-errors',
      '--ignore-certificate-errors-spki-list'
    ]
  }).then(b => b);
  
  const ctx = await context.newContext({
    viewport,
    userAgent,
    locale: 'en-GB',
    timezoneId: 'Europe/London',
    permissions: ['geolocation', 'notifications'],
    ignoreHTTPSErrors: true
  });
  
  // Inject stealth scripts
  const page = await ctx.newPage();
  await page.addInitScript(STEEALTH_SCRIPTS.join('\n'));
  
  // Randomize mouse movements
  await ctx.route('**/*', route => {
    const request = route.request();
    if (request.resourceType() === 'image' || request.resourceType() === 'media') {
      route.abort();
    } else {
      route.continue();
    }
  });
  
  return { browser: context, context: ctx, page };
}

/**
 * Human-like mouse movement
 */
async function humanMove(page, x, y) {
  await page.mouse.move(x, y, { steps: 5 + Math.floor(Math.random() * 10) });
}

/**
 * Human-like scroll
 */
async function humanScroll(page, amount = 200) {
  await page.evaluate((scroll) => {
    window.scrollBy(0, scroll);
  }, amount + Math.floor(Math.random() * 200));
}

/**
 * Random delay
 */
async function delay(min = 1000, max = 3000) {
  await new Promise(r => setTimeout(r, min + Math.random() * (max - min)));
}

/**
 * Navigate with retry and human behavior
 */
async function navigate(page, url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      console.log(`[Stealth] Navigating to ${url}...`);
      
      // Random delay before navigation
      await delay(500, 2000);
      
      await page.goto(url, { 
        waitUntil: 'domcontentloaded',
        timeout: 30000 
      });
      
      // Random scroll to look human
      await humanScroll(page, Math.floor(Math.random() * 500));
      
      // Wait for content
      await delay(2000, 4000);
      
      return true;
    } catch (e) {
      console.log(`[Stealth] Attempt ${i + 1} failed: ${e.message}`);
      await delay(2000, 5000);
    }
  }
  return false;
}

/**
 * Extract data with multiple selector attempts
 */
async function extract(page, selectors) {
  for (const selector of selectors.split(', ')) {
    try {
      const elements = await page.$$(selector);
      if (elements.length > 0) {
        return { selector, elements, count: elements.length };
      }
    } catch (e) {
      // Selector failed, try next
    }
  }
  return { selector: null, elements: [], count: 0 };
}

/**
 * Full page screenshot
 */
async function screenshot(page, path) {
  await page.screenshot({ path, fullPage: true });
  console.log(`[Stealth] Screenshot saved: ${path}`);
}

module.exports = {
  createStealthBrowser,
  humanMove,
  humanScroll,
  delay,
  navigate,
  extract,
  screenshot,
  STEEALTH_SCRIPTS,
  REALISTIC_USER_AGENTS,
  REALISTIC_VIEWPORTS
};