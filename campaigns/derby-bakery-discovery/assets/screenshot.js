const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  // Set viewport
  await page.setViewportSize({ width: 1280, height: 800 });
  
  console.log('Navigating to Google Maps...');
  await page.goto('https://www.google.com/maps/search/Derby+Pyclet+Parlour+Derby', { 
    waitUntil: 'networkidle', 
    timeout: 30000 
  });
  
  const screenshotPath = path.join(__dirname, '01-pyclet-parlour-maps.png');
  await page.screenshot({ path: screenshotPath, fullPage: false });
  console.log('Saved:', screenshotPath);
  
  await browser.close();
  console.log('Done!');
})();