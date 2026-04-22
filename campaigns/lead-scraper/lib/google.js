/**
 * Lead Scraper - Layer 2: Google Search Results Scraping
 * Scrapes Google search results pages for business listings
 */

const cheerio = require('cheerio');
const { sleep, randomDelay, getRandomUserAgent } = require('./utils');

// Google search queries to try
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
  'bakers near Derby DE24',
  'bakery Allenton Derby',
  'bakery Mickleover Derby',
  'bakery Littleover Derby',
  'bakery Chaddesden Derby',
  'bakery Spondon Derby',
  'bakery Belper near Derby',
  'bakery Ilkeston near Derby'
];

/**
 * Scrape Google search results for a query
 */
async function scrapeGoogleSearch(query, page = 0) {
  const start = page * 10;
  const url = `https://www.google.com/search?q=${encodeURIComponent(query)}&start=${start}&cr=countryUK&hl=en`;
  
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': getRandomUserAgent(),
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-GB,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Cache-Control': 'no-cache'
      }
    });

    if (!response.ok) {
      return { query, page, results: [], error: `HTTP ${response.status}` };
    }

    const html = await response.text();
    const $ = cheerio.load(html);
    const results = [];

    // Google search result selectors
    $('.g, .BxYIAd, .CCgQ5').each((i, el) => {
      const $el = $(el);
      
      // Extract title and URL
      const titleEl = $el.find('h3 a, .DKVJzd').first();
      const title = titleEl.text().trim();
      const url = titleEl.attr('href') || '';
      
      // Extract snippet
      const snippet = $el.find('.VwiC3b, .IsZvec').first().text().trim();
      
      // Extract address/phone from snippet
      const addressMatch = snippet.match(/\d+[\s\w]+,\s*Derby[DE\d\s]*/i);
      const address = addressMatch ? addressMatch[0].trim() : '';
      
      const phoneMatch = snippet.match(/0\d{2,4}[\s\-]?\d{6,}/);
      const phone = phoneMatch ? phoneMatch[0].trim() : '';
      
      // Extract source (usually domain)
      const sourceEl = $el.find('.q:xN5P .IuHkx').first();
      const source = sourceEl.text().replace(' › ', '').trim() || 'Google';
      
      if (title && !title.includes('Cached') && !title.includes('Similar')) {
        results.push({
          name: cleanBusinessName(title),
          snippet: snippet.substring(0, 300),
          url: cleanUrl(url),
          address,
          phone,
          source: source.replace('Search for ', '').trim(),
          query,
          scrapedAt: new Date().toISOString()
        });
      }
    });

    // Check for "People also search for" section
    $('.fCBJge, .w1q3G').each((i, el) => {
      const $el = $(el);
      const name = $el.text().trim();
      if (name && name.length > 3 && name.length < 100) {
        // Check if not already in results
        const exists = results.some(r => r.name.toLowerCase().includes(name.toLowerCase()));
        if (!exists) {
          results.push({
            name: cleanBusinessName(name),
            snippet: 'People also searched',
            url: '',
            address: '',
            phone: '',
            source: 'Google Related',
            query,
            scrapedAt: new Date().toISOString()
          });
        }
      }
    });

    return {
      query,
      page,
      url,
      results,
      totalFound: results.length
    };

  } catch (error) {
    return { query, page, results: [], error: error.message };
  }
}

/**
 * Scrape multiple pages for a query
 */
async function scrapeQueryPages(query, maxPages = 3) {
  const results = [];
  
  console.log(`[Google] "${query}" - scraping ${maxPages} pages...`);
  
  for (let page = 0; page < maxPages; page++) {
    const pageResults = await scrapeGoogleSearch(query, page);
    results.push(pageResults);
    
    if (pageResults.results.length === 0 && pageResults.error) {
      console.log(`[Google] Page ${page + 1}: ${pageResults.error}`);
    } else {
      console.log(`[Google] Page ${page + 1}: Found ${pageResults.results.length} results`);
    }
    
    await randomDelay(2000, 5000);
  }
  
  return results;
}

/**
 * Scrape all search queries
 */
async function scrapeAllQueries(maxPagesPerQuery = 2) {
  const allResults = [];
  
  for (const query of SEARCH_QUERIES) {
    const queryResults = await scrapeQueryPages(query, maxPagesPerQuery);
    allResults.push(...queryResults);
    
    await randomDelay(3000, 7000);
  }
  
  return allResults;
}

// Utility functions
function cleanBusinessName(title) {
  // Remove " - location" or " | location" suffixes
  let name = title.split(/[-|]/)[0].trim();
  // Remove common suffixes like " - Website", " : website", " - Menu"
  name = name.replace(/\s*[-|:]\s*(website|menu|online|order|tripadvisor|yelp|facebook).*$/i, '');
  name = name.replace(/\s*\(.*\).*$/i, ''); // Remove parenthetical content
  name = name.trim();
  
  return name.substring(0, 100);
}

function cleanUrl(url) {
  // Extract just the domain from Google redirect URL
  if (url.includes('google.com')) return '';
  if (url.startsWith('/url?q=')) {
    try {
      const params = new URL(url, 'https://www.google.com');
      return decodeURIComponent(params.searchParams.get('q') || '');
    } catch (e) {
      return '';
    }
  }
  if (url.startsWith('http')) return url;
  return '';
}

module.exports = {
  SEARCH_QUERIES,
  scrapeGoogleSearch,
  scrapeQueryPages,
  scrapeAllQueries,
  cleanBusinessName,
  cleanUrl
};