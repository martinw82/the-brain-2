#!/usr/bin/env node
/**
 * File-based logger for synthesis LLM calls
 * Writes timestamped JSON lines to logs/synthesis-llm.jsonl
 * Accessible to both user (tail/less) and code
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Place log file at project root: logs/synthesis-llm.jsonl
const projectRoot = path.resolve(__dirname, '../..'); // src/utils/ -> src/ -> project root
const LOG_FILE = path.join(projectRoot, 'logs', 'synthesis-llm.jsonl');

// Ensure logs directory exists
const logDir = path.dirname(LOG_FILE);
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

/**
 * Log a synthesis LLM attempt to file
 * @param {Object} record - { timestamp, chatUri, chunkIndex, provider, model, responseLength, inputTokens, outputTokens, stopReason, isValid, error, phase }
 */
export function logSynthesisAttempt(record) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    ...record,
  });
  try {
    // Append atomically
    fs.appendFileSync(LOG_FILE, line + '\n', 'utf-8');
  } catch (err) {
    // Silently fail — don't crash synthesis if disk full, etc.
    console.error('[logSynthesisAttempt] failed:', err.message);
  }
}

/**
 * Get last N log lines for quick inspection
 * @param {number} n - number of recent entries (default 50)
 */
export function getRecentLogs(n = 50) {
  try {
    const content = fs.readFileSync(LOG_FILE, 'utf-8');
    const lines = content.trim().split('\n').filter(Boolean);
    return lines.slice(-n);
  } catch (err) {
    return [`[log error] ${err.message}`];
  }
}

/**
 * Tail the log file — prints new entries as they arrive
 * @param {number} follow - if true, keeps watching (like tail -f)
 */
export function tailLogs(follow = false) {
  console.log(`📋 Tailingsynthesis logs: ${LOG_FILE}\n`);
  if (follow) {
    // eslint-disable-next-line no-restricted-globals
    const watcher = require('fs').watch(LOG_FILE, (event) => {
      if (event === 'change') {
        const lines = getRecentLogs(5);
        lines.forEach((l) => console.log(l));
        console.log('---');
      }
    });
    console.log('Press Ctrl+C to stop watching...');
    process.on('SIGINT', () => watcher.close());
  } else {
    const lines = getRecentLogs(100);
    lines.forEach((l) => console.log(l));
  }
}

// Allow CLI usage: `node synthesisLogger.js tail`
//if (import.meta.url === `file://${process.argv[1]}`) {
if (process.argv[1] && process.argv[1].endsWith('synthesisLogger.js')) {
  const cmd = process.argv[2];
  if (cmd === 'tail') {
    tailLogs(true);
  } else {
    tailLogs(false);
  }
}
