/**
 * Lead Scraper - Layer 3: Website Qualification
 * Checks if businesses have websites (cheap HTTP check, no LLM needed)
 */

const cheerio = require('cheerio');
const { getRandomUserAgent, randomDelay, parsePhoneNumber } = require('./utils');

// Common website domains to check
const DOMAIN_EXTENSIONS = [
  '.co.uk',
  '.uk',
  '.com',
  '.org',
  '.net'
];

// Website presence indicators
const NO_WEBSITE_INDICATORS = [
  'facebook.com/',
  'tripadvisor.com',
  'yelp.com',
  'thefork.com',
  'opentable.com',
  'booking.com',
  'just-eat.co.uk',
  'ubereats.com',
  'deliveroo.co.uk',
  ' foursquare.com',
  'google.com/maps',
  '.blogspot.com',
  '.wordpress.com',
  '.wix.com',
  '.squarespace.com',
  '.shopify.com',
  '.weebly.com'
];

/**
 * Check if a URL leads to an actual website (not just social/directory)
 */
function hasWebsite(url) {
  if (!url || !url.startsWith('http')) return false;
  
  const lower = url.toLowerCase();
  
  // Check against indicators of NO website
  for (const indicator of NO_WEBSITE_INDICATORS) {
    if (lower.includes(indicator.toLowerCase())) {
      return false;
    }
  }
  
  return true;
}

/**
 * Generate potential website URLs from business name
 */
function generateWebsiteUrls(businessName) {
  const cleanName = businessName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  
  const urls = [];
  
  // Common UK business website patterns
  const patterns = [
    `https://www.${cleanName}.co.uk`,
    `https://${cleanName}.co.uk`,
    `https://www.${cleanName}.uk`,
    `https://${cleanName}.uk`,
    `https://www.${cleanName}.com`,
    `https://${cleanName}.com`,
    `https://the${cleanName}.co.uk`,
    `https://${cleanName}bakery.co.uk`,
    `https://${cleanName}derby.co.uk`,
    `https://www.${cleanName}derby.co.uk`
  ];
  
  return [...new Set(patterns)];
}

/**
 * Check if a URL is a working website
 */
async function checkWebsite(url) {
  if (!url || !url.startsWith('http')) {
    return { url, hasWebsite: false, status: 'invalid' };
  }
  
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      headers: {
        'User-Agent': getRandomUserAgent()
      },
      redirect: 'follow',
      timeout: 5000
    });
    
    if (response.ok) {
      return {
        url,
        hasWebsite: true,
        status: response.status,
        finalUrl: response.url
      };
    }
    
    // Try GET if HEAD fails
    const getResponse = await fetch(url, {
      headers: {
        'User-Agent': getRandomUserAgent(),
        'Accept': 'text/html'
      },
      timeout: 5000
    });
    
    if (getResponse.ok || getResponse.status === 403 || getResponse.status === 301) {
      // 403/301 might still mean website exists
      return {
        url,
        hasWebsite: getResponse.status !== 403,
        status: getResponse.status,
        finalUrl: getResponse.url
      };
    }
    
    return { url, hasWebsite: false, status: response.status };
    
  } catch (error) {
    return { url, hasWebsite: false, status: 'error', error: error.message };
  }
}

/**
 * Check multiple potential URLs for a business
 */
async function checkBusinessWebsite(business) {
  const urls = generateWebsiteUrls(business.name);
  const checks = [];
  
  console.log(`[Qualify] Checking ${urls.length} URLs for "${business.name}"...`);
  
  for (const url of urls) {
    const result = await checkWebsite(url);
    checks.push(result);
    
    if (result.hasWebsite) {
      console.log(`[Qualify] Found website: ${url}`);
      await randomDelay(500, 1000);
      return {
        ...business,
        hasWebsite: true,
        websiteUrl: result.finalUrl || url,
        websiteChecked: new Date().toISOString()
      };
    }
    
    await randomDelay(300, 800);
  }
  
  console.log(`[Qualify] No website found for "${business.name}"`);
  
  return {
    ...business,
    hasWebsite: false,
    websiteUrl: null,
    websiteChecked: new Date().toISOString(),
    potentialUrls: urls
  };
}

/**
 * Batch check multiple businesses for websites
 */
async function batchQualify(businesses, concurrency = 3) {
  const results = [];
  const batchSize = concurrency;
  
  console.log(`[Qualify] Starting batch qualification of ${businesses.length} businesses...`);
  
  for (let i = 0; i < businesses.length; i += batchSize) {
    const batch = businesses.slice(i, i + batchSize);
    const batchPromises = batch.map(b => checkBusinessWebsite(b));
    const batchResults = await Promise.all(batchPromises);
    results.push(...batchResults);
    
    console.log(`[Qualify] Processed ${Math.min(i + batchSize, businesses.length)}/${businesses.length}`);
    
    // Rate limit between batches
    await randomDelay(1000, 2000);
  }
  
  return results;
}

/**
 * Simple website check - just see if there's a non-social link
 */
async function quickWebsiteCheck(url) {
  if (!url || !url.startsWith('http')) {
    return false;
  }
  
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      headers: {
        'User-Agent': getRandomUserAgent()
      },
      timeout: 3000
    });
    
    return response.ok;
  } catch (error) {
    return false;
  }
}

/**
 * Filter businesses without websites
 */
function filterWithoutWebsite(businesses) {
  return businesses.filter(b => !b.hasWebsite);
}

/**
 * Filter businesses with websites
 */
function filterWithWebsite(businesses) {
  return businesses.filter(b => b.hasWebsite);
}

/**
 * Count statistics
 */
function countStats(businesses) {
  const withWebsite = filterWithWebsite(businesses).length;
  const withoutWebsite = filterWithoutWebsite(businesses).length;
  
  return {
    total: businesses.length,
    withWebsite,
    withoutWebsite,
    percentageWithoutWebsite: Math.round((withoutWebsite / businesses.length) * 100)
  };
}

module.exports = {
  hasWebsite,
  generateWebsiteUrls,
  checkWebsite,
  checkBusinessWebsite,
  batchQualify,
  quickWebsiteCheck,
  filterWithoutWebsite,
  filterWithWebsite,
  countStats,
  NO_WEBSITE_INDICATORS
};