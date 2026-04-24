// api/_lib/executors/OpenClawAdapter.js — HTTP Callback adapter (S1-03 Async)
// Brain OS v2.2
//
// Async pattern for long-running tasks:
//   1. Brain POST /execute { job, callback_url }
//      ← Worker returns immediately: { accepted: true, job_id }
//   2. Worker does work (async, minutes)
//   3. Worker POST callback_url { job_id, status, result }
//      ← Brain receives result, continues workflow
//
// For short tasks, worker can return immediately with result.

import crypto from 'crypto';

/**
 * OpenClaw HTTP Callback adapter.
 * Supports both sync (immediate) and async (callback) patterns.
 */
export class OpenClawAdapter {
  constructor(worker) {
    this.worker = worker;
    this.timeout = 30000; // 30s for initial accept response
    this.db = null;
  }

  /**
   * Execute via HTTP POST with callback URL for async completion.
   *
   * @param {object} execPkg - The Execution Package per Contract v1.2
   * @param {object} options - Execution options
   * @param {string} options.callbackUrl - Brain URL for worker to POST result
   * @returns {object} - { status: 'accepted', job_id } or immediate result
   */
  async execute(execPkg, options = {}) {
    const httpUrl = this.worker.capabilities?.http_url;
    const { callbackUrl } = options;

    if (!httpUrl) {
      return {
        status: 'failed',
        error: 'Worker missing http_url capability.',
      };
    }

    if (!callbackUrl) {
      return {
        status: 'failed',
        error: 'Brain must provide callbackUrl for async completion.',
      };
    }

    try {
      return await this._executeViaHttpPost(httpUrl, execPkg, callbackUrl);
    } catch (e) {
      console.error(`[OpenClaw] HTTP POST failed: ${e.message}`);
      return {
        status: 'failed',
        error: `Worker execution failed: ${e.message}`,
      };
    }
  }

  /**
   * POST to worker with callback URL for async completion.
   */
  async _executeViaHttpPost(url, execPkg, callbackUrl) {
    const baseUrl = url.replace(/\/$/, '');
    const endpoint = `${baseUrl}/execute`;
    const workerToken = this.worker.capabilities?.worker_token || '';

    const headers = {
      'Content-Type': 'application/json',
    };
    if (workerToken) {
      headers['Authorization'] = `Bearer ${workerToken}`;
    }

    // Include callback URL so worker can POST result back when done
    const body = JSON.stringify({
      ...execPkg,
      callback_url: callbackUrl,
      job_id: execPkg.task_id || crypto.randomUUID(),
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      console.log(`[OpenClaw] POST ${endpoint} - Step: ${execPkg.step_ref}`);
      console.log(`[OpenClaw] Callback URL: ${callbackUrl}`);

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const result = await response.json();

      // Worker can return immediately (sync) or accept (async)
      if (result.status === 'accepted' || result.accepted === true) {
        console.log(`[OpenClaw] Worker accepted job: ${result.job_id}`);
        // Return pending - actual result will come via callback
        return {
          task_id: execPkg.task_id,
          status: 'pending',
          job_id: result.job_id,
          message: 'Job accepted by worker, awaiting callback',
          _async: true,
        };
      }

      // Immediate result (sync)
      console.log(`[OpenClaw] Worker returned immediately: ${result.status}`);
      return {
        task_id: result.task_id || execPkg.task_id,
        status: result.status || 'failed',
        usage: result.usage || {
          tokens: 0,
          cost_gbp: 0,
          model_used: 'unknown',
        },
        completed_steps: result.completed_steps || 1,
        next_action: result.next_action || 'continue',
        manifest: result.manifest || {
          created_files: [],
          proposed_entities: [],
        },
        insights: result.insights || '',
        _async: false,
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

export default OpenClawAdapter;
