/**
 * Lead Scraper - Playwright Scraper (Fallback for anti-bot sites)
 * Uses headless browser to bypass anti-bot detection
 */

const { chromium } = require('playwright');
const { sleep, randomDelay } = require('./utils');

/**
 * Scrape using Playwright (bypasses most anti-bot)
 */
async function scrapeWithPlaywright(url, selectors = {}) {
  let browser;
  
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 800 },
      ignoreHTTPSErrors: true
    });
    
    const page = await context.newPage();
    
    // Block anti-bot detection scripts
    await page.addInitScript(() => {
      // Remove webdriver property
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
      // Spoof plugins
      Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3] });
      // Spoof languages
      Object.defineProperty(navigator, 'languages', { get: () => ['en-GB', 'en'] });
    });
    
    console.log(`[Playwright] Loading ${url}...`);
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    
    // Wait a bit to look more human
    await sleep(1000, 2000);
    
    const results = [];
    
    // Try to extract listings
    const listingSelectors = selectors.listings ? selectors.listings.split(', ') : ['li', '.result', '.listing'];
    
    for (const selector of listingSelectors) {
      const elements = await page.$$(selector);
      
      for (const el of elements) {
        try {
          const name = await el.$eval(selectors.name || 'h3, h2', el => el.textContent).catch(() => '');
          const address = await el.$eval(selectors.address || '.address', el => el.textContent).catch(() => '');
          const phone = await el.$eval(selectors.phone || '.phone, .tel', el => el.textContent).catch(() => '');
          
          if (name && name.trim().length > 2) {
            results.push({
              name: name.trim(),
              address: address.trim(),
              phone: phone.trim(),
              url,
              source: 'playwright',
              scrapedAt: new Date().toISOString()
            });
          }
        } catch (e) {
          // Element might not have that selector
        }
      }
      
      if (results.length > 0) break;
    }
    
    await browser.close();
    return results;
    
  } catch (error) {
    if (browser) await browser.close().catch(() => {});
    return [];
  }
}

/**
 * Scrape multiple pages with Playwright
 */
async function scrapePagesWithPlaywright(urls, selectors = {}) {
  const allResults = [];
  
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      viewport: { width: 1280, height: 800 }
    });
    
    for (const url of urls) {
      const page = await context.newPage();
      
      try {
        console.log(`[Playwright] ${url}`);
        await page.goto(url, { waitUntil: 'networkidle', timeout: 20000 });
        await sleep(2000, 4000);
        
        const elements = await page.$$('.result, .listing, .business');
        
        for (const el of elements) {
          const name = await el.$eval('h3, h2 a, .name', e => e.textContent).catch(() => '');
          if (name) {
            allResults.push({
              name: name.trim(),
              source: 'playwright',
              url,
              scrapedAt: new Date().toISOString()
            });
          }
        }
        
      } catch (e) {
        console.log(`[Playwright] Error: ${e.message}`);
      }
      
      await randomDelay(3000, 6000);
    }
    
    await browser.close();
    
  } catch (error) {
    if (browser) await browser.close().catch(() => {});
  }
  
  return allResults;
}

module.exports = {
  scrapeWithPlaywright,
  scrapePagesWithPlaywright
};