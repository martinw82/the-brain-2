/**
 * Capability Detector
 * 
 * Auto-detects system capabilities for the worker.
 */

import { execSync } from 'child_process';
import fs from 'fs-extra';
import os from 'os';

export async function detectCapabilities() {
  const caps = {
    platform: `${process.platform}/${process.arch}`,
    node: process.version,
    hostname: os.hostname(),
    cpus: os.cpus().length,
    memory_gb: Math.round(os.totalmem() / 1024 / 1024 / 1024),
  };

  // Detect Remotion
  caps['video.render'] = await detectRemotion();

  // Detect FFmpeg
  caps['ffmpeg'] = await detectFFmpeg();

  // Detect Git
  caps['git'] = await detectCommand('git');

  // Detect Docker
  caps['docker'] = await detectCommand('docker');

  // Detect shell
  caps['shell'] = true;

  // Detect Python
  caps['python'] = await detectCommand('python') || await detectCommand('python3');

  // Detect browser automation (Playwright/Puppeteer)
  caps['browser'] = await detectBrowser();

  // Detect GPU
  caps['gpu'] = await detectGPU();

  // File handling
  caps['max_file_size_mb'] = 500; // Conservative default

  // Note: capabilities like web_search, web_fetch, llm, image.generate
  // can't be auto-detected — they're declared via worker config and merged
  // in SpineWorker.start(): { ...detectedCaps, ...this.config.capabilities }

  return caps;
}

async function detectRemotion() {
  try {
    // Check if remotion is installed globally
    execSync('npx remotion --version', { stdio: 'ignore' });
    return {
      available: true,
      engine: 'remotion',
      method: 'npx',
      supported_formats: ['mp4', 'webm', 'mov', 'prores']
    };
  } catch {
    return {
      available: false,
      reason: 'Remotion not installed. Run: npm install -g remotion'
    };
  }
}

async function detectFFmpeg() {
  try {
    const version = execSync('ffmpeg -version', { encoding: 'utf8' });
    const match = version.match(/ffmpeg version ([\d.]+)/);
    return {
      available: true,
      version: match ? match[1] : 'unknown'
    };
  } catch {
    return {
      available: false,
      reason: 'FFmpeg not installed'
    };
  }
}

async function detectBrowser() {
  // Check for Playwright
  try {
    execSync('npx playwright --version', { stdio: 'ignore', timeout: 10000 });
    return { available: true, engine: 'playwright' };
  } catch {
    // fall through
  }

  // Check for Puppeteer
  try {
    execSync('node -e "require(\'puppeteer\')"', { stdio: 'ignore', timeout: 5000 });
    return { available: true, engine: 'puppeteer' };
  } catch {
    // fall through
  }

  // Check for Chrome/Chromium directly
  const chromePaths = ['google-chrome', 'chromium', 'chromium-browser'];
  for (const chrome of chromePaths) {
    try {
      execSync(`${chrome} --version`, { stdio: 'ignore', timeout: 5000 });
      return { available: true, engine: 'chrome', binary: chrome };
    } catch {
      continue;
    }
  }

  return { available: false, reason: 'No browser automation runtime found' };
}

async function detectGPU() {
  // Check for NVIDIA GPU via nvidia-smi
  try {
    const output = execSync('nvidia-smi --query-gpu=name,memory.total --format=csv,noheader', {
      encoding: 'utf8',
      timeout: 5000,
    });
    const lines = output.trim().split('\n');
    return {
      available: true,
      type: 'nvidia',
      devices: lines.map(line => {
        const [name, memory] = line.split(',').map(s => s.trim());
        return { name, memory };
      }),
    };
  } catch {
    // No NVIDIA GPU or nvidia-smi not available
  }

  return { available: false };
}

async function detectCommand(cmd) {
  try {
    execSync(`${cmd} --version`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

export default { detectCapabilities };
