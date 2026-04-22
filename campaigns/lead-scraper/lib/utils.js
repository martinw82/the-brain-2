/**
 * Lead Scraper - Utility Functions
 */

const fs = require('fs');
const path = require('path');

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36'
];

/**
 * Get a random user agent string
 */
function getRandomUserAgent() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

/**
 * Random delay between min and max milliseconds
 */
async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Random delay between min and max milliseconds
 */
function randomDelay(minMs, maxMs) {
  const delay = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return sleep(delay);
}

/**
 * Deduplicate businesses by name (case-insensitive)
 */
function deduplicate(businesses) {
  const seen = new Map();
  
  for (const business of businesses) {
    const key = business.name.toLowerCase().trim();
    if (!seen.has(key)) {
      seen.set(key, business);
    }
  }
  
  return Array.from(seen.values());
}

/**
 * Parse phone number to standard format
 */
function parsePhoneNumber(phone) {
  if (!phone) return null;
  
  // Extract all digit sequences
  const digits = phone.replace(/\D/g, '');
  
  // UK numbers: 07454 852686 (mobile), 01332 762698 (landline)
  if (digits.length === 11 && (digits.startsWith('07') || digits.startsWith('01'))) {
    return `${digits.substring(0, 5)} ${digits.substring(5)}`;
  }
  
  // Already formatted
  if (phone.match(/^\d{5}\s\d{6}/)) {
    return phone;
  }
  
  return phone.substring(0, 20);
}

/**
 * Save results to file (JSON or CSV)
 */
function saveResults(data, filePath, format = 'json') {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  
  if (format === 'json') {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  } else if (format === 'csv') {
    const headers = Object.keys(data[0] || {});
    const csv = [
      headers.join(','),
      ...data.map(row => 
        headers.map(h => `"${(row[h] || '').toString().replace(/"/g, '""')}"`).join(',')
      )
    ].join('\n');
    fs.writeFileSync(filePath, csv);
  }
  
  console.log(`Saved ${data.length} records to ${filePath}`);
}

/**
 * Load results from file
 */
function loadResults(filePath) {
  if (!fs.existsSync(filePath)) {
    return [];
  }
  
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.json') {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }
  
  return [];
}

/**
 * Normalize UK address
 */
function normalizeAddress(address) {
  if (!address) return '';
  
  return address
    .replace(/\s+/g, ' ')
    .replace(/,+\s*,+/g, ',')
    .replace(/,\s*$/, '')
    .replace(/Derby\s+DE\d+/i, match => match.toUpperCase())
    .trim();
}

/**
 * Check if business is likely a duplicate based on name similarity
 */
function isLikelyDuplicate(name1, name2) {
  const a = name1.toLowerCase().replace(/[^a-z]/g, '');
  const b = name2.toLowerCase().replace(/[^a-z]/g, '');
  
  // Exact match
  if (a === b) return true;
  
  // One contains the other
  if (a.includes(b) || b.includes(a)) return true;
  
  // Levenshtein distance < 3 (simple check)
  if (Math.abs(a.length - b.length) < 3) {
    let diff = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      if (a[i] !== b[i]) diff++;
    }
    if (diff <= 2) return true;
  }
  
  return false;
}

/**
 * Parse UK postcode from address string
 */
function extractPostcode(address) {
  if (!address) return null;
  
  const match = address.match(/DE\d[A-Z]\d\s*\d[A-Z]{2}/i);
  return match ? match[0].toUpperCase() : null;
}

/**
 * Classify business type from name
 */
function classifyBusiness(name) {
  const lower = name.toLowerCase();
  
  if (lower.includes('cafe') || lower.includes('coffee') || lower.includes('espresso')) {
    return 'cafe';
  }
  if (lower.includes('restaurant') || lower.includes('bistro') || lower.includes('grill')) {
    return 'restaurant';
  }
  if (lower.includes('hotel') || lower.includes('inn') || lower.includes('lodge')) {
    return 'hotel';
  }
  if (lower.includes('shop') || lower.includes('store') || lower.includes('market')) {
    return 'shop';
  }
  
  return 'bakery'; // Default
}

/**
 * Filter businesses by type
 */
function filterByType(businesses, type) {
  return businesses.filter(b => b.type === type);
}

/**
 * Generate timestamp for filenames
 */
function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
}

module.exports = {
  getRandomUserAgent,
  sleep,
  randomDelay,
  deduplicate,
  parsePhoneNumber,
  saveResults,
  loadResults,
  normalizeAddress,
  isLikelyDuplicate,
  extractPostcode,
  classifyBusiness,
  filterByType,
  timestamp,
  USER_AGENTS
};