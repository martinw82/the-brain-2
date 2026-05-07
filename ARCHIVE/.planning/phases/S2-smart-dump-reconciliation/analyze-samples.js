#!/usr/bin/env node
/**
 * Analyze full llm_raw samples to identify exact parse failure point
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SAMPLES_FILE = path.join(__dirname, 'parse_error_full_samples.json');

const samples = JSON.parse(fs.readFileSync(SAMPLES_FILE, 'utf-8'));

for (const sample of samples) {
  console.log('\n========================================');
  console.log(`URI: ${sample.uri}`);
  console.log(`Error: ${sample.parse_error}`);
  console.log(`LLM raw length: ${sample.llm_raw_length}`);
  console.log('--- FULL llm_raw (last 500 chars) ---');
  console.log(sample.llm_raw.slice(-500));
  console.log('--- END ---');

  // Try to parse to see exact failure
  try {
    JSON.parse(sample.llm_raw);
    console.log('✅ PARSE SUCCEEDED (unexpected)');
  } catch (e) {
    console.log(`❌ Parse failed: ${e.message}`);
    // Show context around error position
    const pos = parseInt(sample.parse_error.match(/position (\d+)/)?.[1] || '0');
    if (pos > 0) {
      const start = Math.max(0, pos - 200);
      const end = Math.min(sample.llm_raw.length, pos + 200);
      console.log(`\nContext around position ${pos} (chars ${start}-${end}):`);
      console.log(sample.llm_raw.slice(start, end));
      console.log(`\n^--- target position at ${pos} (char code: ${sample.llm_raw.charCodeAt(pos)})`);
    }
  }
}
