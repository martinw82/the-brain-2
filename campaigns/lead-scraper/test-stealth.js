#!/usr/bin/env node
/**
 * Test stealth browser
 */

const stealth = require('./lib/stealth-browser');

async function test() {
  console.log('🚀 Starting Stealth Browser Test...\n');
  
  const { browser, page } = await stealth.createStealthBrowser('firefox');
  
  console.log('✅ Browser launched');
  
  // Test DuckDuckGo (easy target)
  const success = await stealth.navigate(page, 'https://duckduckgo.com/?q=bakery+Derby+UK');
  
  if (success) {
    console.log('✅ Page loaded');
    
    // Take screenshot
    await stealth.screenshot(page, './output/stealth-test.png');
    
    // Try to extract search results
    const results = await stealth.extract(page, '.result, .web-result, li');
    console.log(`Found ${results.count} results`);
    
    // Get page title
    const title = await page.title();
    console.log(`Title: ${title}`);
  } else {
    console.log('❌ Navigation failed');
  }
  
  await browser.close();
  console.log('\n✅ Test complete');
}

test().catch(console.error);