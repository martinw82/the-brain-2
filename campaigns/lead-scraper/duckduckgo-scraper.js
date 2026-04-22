/**
 * Lead Scraper - DuckDuckGo with Stealth Browser
 * Uses stealth browser for scraping
 */

const stealth = require('./stealth-browser');
const { sleep, deduplicate, saveResults } = require('./utils');

// Search queries optimized for DuckDuckGo
const SEARCH_QUERIES = [
  'bakery Derby UK',
  'bakeries Derby',
  'bakery shops Derby UK',
  'local bakeries Derby',
  'artisan bakery Derby',
  'cake shop Derby UK',
  'wedding cakes Derby',
  'bread bakery Derby',
  'pastry shop Derby',
  'confectioners Derby UK',
  'bakers near Derby DE1',
  'bakers near Derby DE23',
  'bakery Allenton Derby',
  'bakery Mickleover Derby',
  'bakery Littleover Derby',
  'bakery Chaddesden Derby',
  'bakery Belper',
  'bakery Ilkeston',
  'bakers Castle Donington',
  'bakers Long Eaton'
];

/**
 * Scrape DuckDuckGo with stealth browser
 */
async function scrapeDuckDuckGo(query, maxPages = 3) {
  console.log(`\n🔍 DuckDuckGo: "${query}"`);
  
  const { browser, page } = await stealth.createStealthBrowser('firefox');
  const results = [];
  
  try {
    for (let pageNum = 0; pageNum < maxPages; pageNum++) {
      const url = pageNum === 0 
        ? `https://duckduckgo.com/?q=${encodeURIComponent(query)}`
        : `https://duckduckgo.com/?q=${encodeURIComponent(query)}&s=${pageNum * 30}`;
      
      const success = await stealth.navigate(page, url);
      
      if (!success) {
        console.log(`  Page ${pageNum + 1}: Navigation failed`);
        continue;
      }
      
      // Extract results
      const pageResults = await page.evaluate(() => {
        const results = [];
        
        // DuckDuckGo result selectors
        const selectors = [
          '.result__body',
          '.result',
          '.web-result',
          'article[data-result]'
        ];
        
        for (const sel of selectors) {
          const elements = document.querySelectorAll(sel);
          if (elements.length > 0) {
            elements.forEach(el => {
              try {
                const titleEl = el.querySelector('.result__title, h2 a, a[data-testid]');
                const title = titleEl?.textContent?.trim() || '';
                const url = titleEl?.href || el.querySelector('a')?.href || '';
                const snippet = el.querySelector('.result__snippet, .result__description')?.textContent?.trim() || '';
                const domain = el.querySelector('.result__domain')?.textContent?.trim() || '';
                
                if (title && !title.includes('Cached')) {
                  results.push({
                    name: title.replace(/\\s*[-|–]\\s*.*$/, '').trim(),
                    url: url,
                    snippet: snippet.substring(0, 300),
                    domain: domain,
                    source: 'DuckDuckGo'
                  });
                }
              } catch (e) {}
            });
            break;
          }
        }
        
        return results;
      });
      
      console.log(`  Page ${pageNum + 1}: Found ${pageResults.length} results`);
      results.push(...pageResults);
      
      await stealth.delay(2000, 4000);
    }
    
  } catch (error) {
    console.log(`Error: ${error.message}`);
  } finally {
    await browser.close();
  }
  
  return results;
}

/**
 * Scrape all queries
 */
async function scrapeAllQueries(maxPagesPerQuery = 2) {
  console.log('🎯 DuckDuckGo Stealth Scraper');
  console.log(`   Queries: ${SEARCH_QUERIES.length}`);
  console.log(`   Max pages per query: ${maxPagesPerQuery}\n`);
  
  const allResults = [];
  
  for (let i = 0; i < SEARCH_QUERIES.length; i++) {
    console.log(`\n[${i + 1}/${SEARCH_QUERIES.length}]`);
    const results = await scrapeDuckDuckGo(SEARCH_QUERIES[i], maxPagesPerQuery);
    allResults.push(...results);
    
    // Rate limit between queries
    if (i < SEARCH_QUERIES.length - 1) {
      console.log('   Waiting before next query...');
      await stealth.delay(3000, 6000);
    }
  }
  
  return allResults;
}

// CLI
if (require.main === module) {
  const query = process.argv[2] || 'bakery Derby UK';
  const pages = parseInt(process.argv[3]) || 3;
  
  scrapeDuckDuckGo(query, pages).then(results => {
    const unique = deduplicate(results);
    console.log(`\n✅ Total: ${results.length}, Unique: ${unique.length}`);
    
    saveResults(unique, './output/duckduckgo-leads.json');
    process.exit(0);
  }).catch(console.error);
}

module.exports = {
  SEARCH_QUERIES,
  scrapeDuckDuckGo,
  scrapeAllQueries
};