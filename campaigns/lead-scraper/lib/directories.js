/**
 * Lead Scraper - Tier 1: Directory Scraping
 * Scrapes UK business directories for local businesses
 */

const cheerio = require('cheerio');
const { sleep, randomDelay, getRandomUserAgent } = require('./utils');

const DIRECTORIES = [
  {
    name: '192.com',
    baseUrl: 'https://www.192.com/atoz/business',
    searchPath: '/derby/bakers--shops/',
    pagination: '?page=', // Append page number
    maxPages: 10,
    selectors: {
      name: '.business-name, .company-name, h2 a',
      address: '.address, .location',
      phone: '.telephone, .phone',
      listings: '.results-list li, .business-card, article'
    }
  },
  {
    name: 'Yell.com',
    baseUrl: 'https://www.yell.com/ucs/UcsSearchAct.do',
    searchPath: '?keywords=baker&location=Derby&scratch=Y',
    pagination: '&pageNum=', // Append page number
    maxPages: 10,
    selectors: {
      name: '.businessCard-title, h3 a',
      address: '.businessCard-address, .address',
      phone: '.businessCard-tel, .telephone',
      listings: '.businessCard, .results li'
    }
  },
  {
    name: 'Cylex',
    baseUrl: 'https://www.cylex.uk.co/search.php',
    searchPath: '?search=baker&where=Derby',
    pagination: '&page=', // Append page number
    maxPages: 8,
    selectors: {
      name: '.company_name a, .company-name',
      address: '.address, .company_address',
      phone: '.phone, .tel',
      listings: '.company_listing, .result-item'
    }
  },
  {
    name: 'MisterWhat',
    baseUrl: 'https://www.misterwhat.co.uk/search',
    searchPath: '?term=baker&location=Derby',
    pagination: '&page=', // Append page number
    maxPages: 8,
    selectors: {
      name: '.company-name a, h3 a',
      address: '.address, .location',
      phone: '.phone, .tel',
      listings: '.results li, .company-item'
    }
  },
  {
    name: 'TouchLocal',
    baseUrl: 'https://www.touchlocal.com/search/',
    searchPath: '?q=baker&loc=Derby',
    pagination: '&page=', // Append page number
    maxPages: 8,
    selectors: {
      name: '.listing-name, .name h3 a',
      address: '.listing-address, .address',
      phone: '.listing-phone, .phone',
      listings: '.listing, .result-item'
    }
  },
  {
    name: 'Scoot',
    baseUrl: 'https://www.scoot.co.uk/uk/derby/business',
    searchPath: '?category=baker',
    pagination: '&page=', // Append page number
    maxPages: 6,
    selectors: {
      name: '.name h2 a, .business-name',
      address: '.address, .location',
      phone: '.phone, .tel',
      listings: '.business-listing, .listing'
    }
  },
  {
    name: 'FreeIndex',
    baseUrl: 'https://www.freeindex.co.uk/search.php',
    searchPath: '?keywords=baker&location=Derby',
    pagination: '&page=', // Append page number
    maxPages: 10,
    selectors: {
      name: '.company_name a, h3 a',
      address: '.address, .location',
      phone: '.phone, .tel',
      listings: '.listing, .result'
    }
  },
  {
    name: 'TheBestOf',
    baseUrl: 'https://www.thebestof.co.uk/derby/find',
    searchPath: '?q=baker',
    pagination: '&page=', // Append page number
    maxPages: 5,
    selectors: {
      name: '.listing-title h3 a, .name',
      address: '.address, .location',
      phone: '.phone, .tel',
      listings: '.listing, .result-item'
    }
  },
  {
    name: 'UK Web Directories',
    baseUrl: 'https://www.ukwebdirectories.com/derby',
    searchPath: '?cat=baker&type=business',
    pagination: '&page=', // Append page number
    maxPages: 5,
    selectors: {
      name: '.company-name h3, h3 a',
      address: '.address',
      phone: '.phone',
      listings: '.listing, .item'
    }
  },
  {
    name: 'HotFrog UK',
    baseUrl: 'https://www.hotfrog.co.uk/search',
    searchPath: '?q=baker&l=Derby',
    pagination: '&page=', // Append page number
    maxPages: 8,
    selectors: {
      name: '.company-name, h3 a',
      address: '.address',
      phone: '.phone',
      listings: '.listing, .result'
    }
  }
];

const LOCATION_VARIANTS = [
  'Derby',
  'Derbyshire',
  'DE1 Derby',
  'DE23 Derby',
  'East Midlands'
];

/**
 * Scrape a single directory page
 */
async function scrapeDirectoryPage(directory, pageNum = 1, keyword = 'baker') {
  const url = `${directory.baseUrl}${directory.searchPath}${directory.pagination}${pageNum}`;
  
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': getRandomUserAgent(),
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-GB,en;q=0.9,en;q=0.8',
        'Accept-Encoding': 'gzip, deflate, br',
        'DNT': '1',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'same-origin',
        'Sec-Fetch-User': '?1',
        'Cache-Control': 'max-age=0',
        'Referer': directory.baseUrl,
        'Origin': directory.baseUrl
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
      return { directory: directory.name, page: pageNum, businesses: [], error: `HTTP ${response.status}` };
    }

    const html = await response.text();
    const $ = cheerio.load(html);
    const businesses = [];

    // Try multiple selectors
    const listingSelectors = directory.selectors.listings.split(', ');
    
    for (const selector of listingSelectors) {
      $(selector).each((i, el) => {
        const $el = $(el);
        
        // Try to extract business info
        const nameSelectors = directory.selectors.name.split(', ');
        const addressSelectors = directory.selectors.address.split(', ');
        const phoneSelectors = directory.selectors.phone.split(', ');
        
        let name = '';
        let address = '';
        let phone = '';
        
        for (const ns of nameSelectors) {
          name = $el.find(ns).first().text().trim();
          if (name) break;
        }
        
        for (const as of addressSelectors) {
          address = $el.find(as).first().text().trim();
          if (address) break;
        }
        
        for (const ps of phoneSelectors) {
          phone = $el.find(ps).first().text().trim();
          if (phone) break;
        }
        
        if (name && name.length > 2 && name.length < 100) {
          businesses.push({
            name: cleanName(name),
            address: cleanAddress(address),
            phone: cleanPhone(phone),
            source: directory.name,
            sourceUrl: url,
            scrapedAt: new Date().toISOString()
          });
        }
      });
      
      if (businesses.length > 0) break;
    }

    return {
      directory: directory.name,
      page: pageNum,
      url,
      businesses,
      totalFound: businesses.length
    };

  } catch (error) {
    return { directory: directory.name, page: pageNum, businesses: [], error: error.message };
  }
}

/**
 * Scrape multiple pages from a directory
 */
async function scrapeDirectory(directory, keyword = 'baker', pages = null) {
  const maxPages = pages || directory.maxPages;
  const results = [];
  
  console.log(`[${directory.name}] Starting scrape (up to ${maxPages} pages)...`);
  
  for (let page = 1; page <= maxPages; page++) {
    const result = await scrapeDirectoryPage(directory, page, keyword);
    results.push(result);
    
    if (result.businesses.length === 0 && result.error) {
      console.log(`[${directory.name}] Page ${page}: Error - ${result.error}`);
    } else {
      console.log(`[${directory.name}] Page ${page}: Found ${result.businesses.length} businesses`);
    }
    
    if (result.businesses.length < 3) {
      console.log(`[${directory.name}] Low results, stopping early`);
      break;
    }
    
    await randomDelay(1000, 3000);
  }
  
  return results;
}

/**
 * Scrape all configured directories
 */
async function scrapeAllDirectories(keyword = 'baker', maxPagesPerDir = null) {
  const allResults = [];
  
  for (const directory of DIRECTORIES) {
    const dirResults = await scrapeDirectory(directory, keyword, maxPagesPerDir);
    allResults.push(...dirResults);
    
    await randomDelay(2000, 5000);
  }
  
  return allResults;
}

// Utility functions
function cleanName(name) {
  return name
    .replace(/\s+/g, ' ')
    .replace(/[^\w\s&'-]/g, '')
    .trim()
    .substring(0, 100);
}

function cleanAddress(address) {
  if (!address) return '';
  return address
    .replace(/\s+/g, ' ')
    .replace(/[\n\r\t]+/g, ', ')
    .replace(/,\s*,/g, ',')
    .trim()
    .substring(0, 200);
}

function cleanPhone(phone) {
  if (!phone) return '';
  return phone
    .replace(/[^\d\s+()-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 20);
}

module.exports = {
  DIRECTORIES,
  LOCATION_VARIANTS,
  scrapeDirectoryPage,
  scrapeDirectory,
  scrapeAllDirectories,
  cleanName,
  cleanAddress,
  cleanPhone
};