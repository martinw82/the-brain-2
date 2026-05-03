#!/usr/bin/env node
/**
 * debug-parse-error.js
 * Fetch full llm_raw content from parse_error chats for analysis.
 */

import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

// Load .env from project root (three levels up from this script)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../../');
dotenv.config({ path: path.join(projectRoot, '.env') });

const OUTPUT_FILE = path.join(__dirname, 'parse_error_full_samples.json');

async function main() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });

  const [rows] = await connection.execute(`
    SELECT 
      uri,
      name,
      created_at,
      status_detail,
      JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.parse_error')) AS parse_error,
      JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.llm_raw')) AS llm_raw,
      JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_provider')) AS provider,
      JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.ai_model')) AS model,
      JSON_EXTRACT(metadata, '$.chunk_count') AS chunk_count,
      LENGTH(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.llm_raw'))) AS llm_raw_length
    FROM rel_entities 
    WHERE type = 'Chat' 
      AND status_detail = 'parse_error'
    ORDER BY created_at DESC 
    LIMIT 20
  `);

  console.log(`Found ${rows.length} parse_error chats`);

  // Filter entries that have llm_raw
  const withLLMRaw = rows.filter(r => r.llm_raw);
  console.log(`${withLLMRaw.length} have llm_raw content`);

  // Write full samples to file
  fs.writeFileSync(
    OUTPUT_FILE,
    JSON.stringify(withLLMRaw, null, 2),
    'utf-8'
  );
  console.log(`Full samples written to: ${OUTPUT_FILE}`);

  // Print concise summary
  console.log('\n=== Summary ===');
  for (const row of withLLMRaw) {
    const { uri, created_at, parse_error, llm_raw_length, provider, model } = row;
    console.log(`\nURI: ${uri}`);
    console.log(`Date: ${created_at}`);
    console.log(`Provider: ${provider || 'unknown'}, Model: ${model || 'unknown'}`);
    console.log(`LLM raw length: ${llm_raw_length}`);
    console.log(`Parse error: ${parse_error}`);
    console.log('--- First 200 chars of llm_raw ---');
    console.log(row.llm_raw.substring(0, 200));
    console.log('--- Last 100 chars of llm_raw ---');
    console.log(row.llm_raw.substring(row.llm_raw.length - 100));
  }

  await connection.end();
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
