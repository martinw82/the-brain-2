#!/usr/bin/env node
/**
 * Detailed step-level logger for synthesis pipeline debugging.
 * Writes timestamped entries to logs/synthesis-steps.log with timing.
 * Far more verbose than synthesis-llm.jsonl — logs every worker step.
 */

import fs from 'fs';
import path from 'path';

const projectRoot = process.cwd();
const LOG_FILE = path.join(projectRoot, 'logs', 'synthesis-steps.log');
const logDir = path.dirname(LOG_FILE);
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

function format(entry) {
  const ts = new Date().toISOString();
  const parts = [ts, entry.uri || '-', entry.phase || '-', entry.message || ''];
  if (entry.durationMs !== undefined) parts.push(`[${entry.durationMs}ms]`);
  if (entry.detail) parts.push(JSON.stringify(entry.detail));
  return parts.join(' | ');
}

export function logStep(entry) {
  try {
    const line = format(entry);
    fs.appendFileSync(LOG_FILE, line + '\n', 'utf-8');
    console.log(`[StepLog] ${line}`);
  } catch (err) {
    console.error('[stepLogger] write failed:', err.message);
  }
}

export function getStepLogs(n = 100) {
  try {
    const content = fs.readFileSync(LOG_FILE, 'utf-8');
    const lines = content.trim().split('\n').filter(Boolean);
    return lines.slice(-n);
  } catch {
    return [];
  }
}
