#!/usr/bin/env node
/**
 * Lead Scraper - Main CLI
 * 3-Layer Lead Discovery Tool
 * 
 * Usage:
 *   node index.js discover --keyword "bakery" --location "Derby"
 *   node index.js qualify --input results.json
 *   node index.js full --keyword "bakery" --location "Derby"
 */

const fs = require('fs');
const path = require('path');
const { Command } = require('commander');

// Import modules
const directories = require('./lib/directories');
const google = require('./lib/google');
const qualify = require('./lib/qualify');
const utils = require('./lib/utils');
const playwright = require('./lib/playwright-scraper');

const PROGRAM_VERSION = '1.0.0';

// Setup CLI
const program = new Command();

program
  .name('lead-scraper')
  .description('3-Layer Lead Discovery Tool for UK Local Businesses')
  .version(PROGRAM_VERSION);

// Layer 1: Directory Discovery
program
  .command('discover')
  .description('Layer 1: Scrape directories for businesses')
  .option('-k, --keyword <keyword>', 'Business keyword', 'bakery')
  .option('-l, --location <location>', 'Location', 'Derby')
  .option('-p, --max-pages <number>', 'Max pages per directory', '5')
  .option('-o, --output <path>', 'Output file path')
  .option('--format <format>', 'Output format (json|csv)', 'json')
  .action(async (options) => {
    console.log('🎯 Lead Scraper - Directory Discovery (Layer 1)');
    console.log(`   Keyword: ${options.keyword}`);
    console.log(`   Location: ${options.location}`);
    console.log(`   Max pages: ${options.maxPages}`);
    console.log('');
    
    const maxPages = parseInt(options.maxPages) || 5;
    const allBusinesses = [];
    
    // Scrape each directory
    for (const directory of directories.DIRECTORIES) {
      console.log(`\n📁 Scraping ${directory.name}...`);
      
      const results = await directories.scrapeDirectory(directory, options.keyword, maxPages);
      
      for (const pageResult of results) {
        allBusinesses.push(...pageResult.businesses);
      }
      
      await utils.randomDelay(2000, 5000);
    }
    
    // Deduplicate
    const unique = utils.deduplicate(allBusinesses);
    console.log(`\n✅ Found ${unique.length} unique businesses`);
    
    // Save results
    const outputPath = options.output || `./output/discover-${options.keyword}-${options.location}-${utils.timestamp()}.${options.format}`;
    
    if (!fs.existsSync(path.dirname(outputPath))) {
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    }
    
    utils.saveResults(unique, outputPath, options.format);
    console.log(`\n📁 Results saved to: ${outputPath}`);
  });

// Layer 2: Google Search
program
  .command('google')
  .description('Layer 2: Scrape Google search results')
  .option('-k, --keyword <keyword>', 'Business keyword', 'bakery Derby UK')
  .option('-p, --max-pages <number>', 'Max pages per query', '3')
  .option('-o, --output <path>', 'Output file path')
  .option('--format <format>', 'Output format (json|csv)', 'json')
  .action(async (options) => {
    console.log('🎯 Lead Scraper - Google Search (Layer 2)');
    console.log(`   Queries: ${google.SEARCH_QUERIES.length}`);
    console.log(`   Max pages per query: ${options.maxPages}`);
    console.log('');
    
    const maxPages = parseInt(options.maxPages) || 3;
    const allResults = [];
    
    for (const query of google.SEARCH_QUERIES) {
      console.log(`\n🔍 "${query}"...`);
      
      const results = await google.scrapeQueryPages(query, maxPages);
      
      for (const pageResult of results) {
        allResults.push(...pageResult.results);
      }
      
      await utils.randomDelay(3000, 7000);
    }
    
    // Deduplicate
    const unique = utils.deduplicate(allResults);
    console.log(`\n✅ Found ${unique.length} unique results`);
    
    // Save
    const outputPath = options.output || `./output/google-${utils.timestamp()}.${options.format}`;
    
    if (!fs.existsSync(path.dirname(outputPath))) {
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    }
    
    utils.saveResults(unique, outputPath, options.format);
    console.log(`\n📁 Results saved to: ${outputPath}`);
  });

// Layer 3: Website Qualification
program
  .command('qualify')
  .description('Layer 3: Check businesses for website existence')
  .option('-i, --input <path>', 'Input JSON file with businesses')
  .option('-o, --output <path>', 'Output file path')
  .option('-c, --concurrency <number>', 'Concurrent checks', '3')
  .action(async (options) => {
    console.log('🎯 Lead Scraper - Website Qualification (Layer 3)');
    console.log(`   Input: ${options.input}`);
    console.log(`   Concurrency: ${options.concurrency}`);
    console.log('');
    
    if (!options.input || !fs.existsSync(options.input)) {
      console.error('❌ Input file not found');
      process.exit(1);
    }
    
    const businesses = utils.loadResults(options.input);
    console.log(`📥 Loaded ${businesses.length} businesses`);
    
    const qualified = await qualify.batchQualify(businesses, parseInt(options.concurrency) || 3);
    
    const stats = qualify.countStats(qualified);
    console.log(`\n📊 Statistics:`);
    console.log(`   With websites: ${stats.withWebsite}`);
    console.log(`   Without websites: ${stats.withoutWebsite} (${stats.percentageWithoutWebsite}%)`);
    
    // Save qualified results
    const outputPath = options.output || `./output/qualified-${utils.timestamp()}.json`;
    utils.saveResults(qualified, outputPath, 'json');
    console.log(`\n📁 Results saved to: ${outputPath}`);
  });

// Full pipeline
program
  .command('full')
  .description('Run all 3 layers in sequence')
  .option('-k, --keyword <keyword>', 'Business keyword', 'bakery')
  .option('-l, --location <location>', 'Location', 'Derby')
  .option('-o, --output <path>', 'Output directory', './output')
  .option('--format <format>', 'Output format (json|csv)', 'json')
  .action(async (options) => {
    console.log('🎯 Lead Scraper - FULL PIPELINE (3 Layers)');
    console.log(`   Keyword: ${options.keyword}`);
    console.log(`   Location: ${options.location}`);
    console.log('');
    
    const outputDir = options.output;
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    // Layer 1: Directories
    console.log('\n═══════════════════════════════════════════');
    console.log('  LAYER 1: Directory Discovery');
    console.log('═══════════════════════════════════════════\n');
    
    const dirBusinesses = [];
    for (const directory of directories.DIRECTORIES) {
      console.log(`📁 ${directory.name}...`);
      const results = await directories.scrapeDirectory(directory, options.keyword, 3);
      
      // Fallback to Playwright if HTTP fails
      if (results[0]?.error?.includes('403') || results[0]?.error?.includes('fetch failed')) {
        console.log(`[Fallback] Using Playwright for ${directory.name}...`);
        const urls = [];
        for (let p = 1; p <= 3; p++) {
          urls.push(`${directory.baseUrl}${directory.searchPath}${directory.pagination}${p}`);
        }
        const pwResults = await playwright.scrapePagesWithPlaywright(urls, directory.selectors);
        dirBusinesses.push(...pwResults);
      } else {
        for (const pageResult of results) {
          dirBusinesses.push(...pageResult.businesses);
        }
      }
      
      await utils.randomDelay(3000, 7000);
    }
    
    const layer1 = utils.deduplicate(dirBusinesses);
    const layer1Path = `${outputDir}/layer1-directories-${utils.timestamp()}.json`;
    utils.saveResults(layer1, layer1Path, 'json');
    console.log(`\n✅ Layer 1 complete: ${layer1.length} businesses`);
    
    // Layer 2: Google
    console.log('\n═══════════════════════════════════════════');
    console.log('  LAYER 2: Google Search');
    console.log('═══════════════════════════════════════════\n');
    
    const googleResults = [];
    for (const query of google.SEARCH_QUERIES.slice(0, 10)) {
      console.log(`🔍 "${query}"...`);
      const results = await google.scrapeQueryPages(query, 2);
      for (const pageResult of results) {
        googleResults.push(...pageResult.results);
      }
      await utils.randomDelay(3000, 7000);
    }
    
    const layer2 = utils.deduplicate(googleResults);
    const layer2Path = `${outputDir}/layer2-google-${utils.timestamp()}.json`;
    utils.saveResults(layer2, layer2Path, 'json');
    console.log(`\n✅ Layer 2 complete: ${layer2.length} results`);
    
    // Merge layers
    console.log('\n═══════════════════════════════════════════');
    console.log('  MERGING & DE-DUPLICATING');
    console.log('═══════════════════════════════════════════\n');
    
    const merged = [...layer1.map(b => ({ ...b, layer: 1 })), ...layer2.map(b => ({ ...b, layer: 2 }))];
    const unique = utils.deduplicate(merged);
    console.log(`✅ Merged: ${unique.length} unique leads`);
    
    // Layer 3: Qualification
    console.log('\n═══════════════════════════════════════════');
    console.log('  LAYER 3: Website Qualification');
    console.log('═══════════════════════════════════════════\n');
    
    const qualified = await qualify.batchQualify(unique.slice(0, 20), 3); // Limit for speed
    
    const withoutWebsite = qualify.filterWithoutWebsite(qualified);
    const withWebsite = qualify.filterWithWebsite(qualified);
    
    console.log(`\n📊 FINAL STATISTICS:`);
    console.log(`   Total leads: ${unique.length}`);
    console.log(`   With website: ${withWebsite.length}`);
    console.log(`   WITHOUT website (QUALIFIED): ${withoutWebsite.length}`);
    
    // Save final outputs
    const finalPath = `${outputDir}/final-leads-${utils.timestamp()}.json`;
    utils.saveResults(unique, finalPath, 'json');
    
    const qualifiedPath = `${outputDir}/qualified-leads-${utils.timestamp()}.json`;
    utils.saveResults(withoutWebsite, qualifiedPath, 'json');
    
    console.log('\n═══════════════════════════════════════════');
    console.log('  ✅ PIPELINE COMPLETE');
    console.log('═══════════════════════════════════════════');
    console.log(`\n📁 Output files:`);
    console.log(`   ${layer1Path}`);
    console.log(`   ${layer2Path}`);
    console.log(`   ${finalPath}`);
    console.log(`   ${qualifiedPath}`);
  });

// Parse and run
program.parse(process.argv);