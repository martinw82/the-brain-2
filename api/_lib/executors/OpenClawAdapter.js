// api/executors/OpenClawAdapter.js — HTTP/Queue adapter (Phase 2)
// Brain OS v2.2
//
// Replaces the Phase 1 WebSocket stub with two dispatch paths:
//   Path A: Direct HTTP push to reachable workers (http_url in capabilities)
//   Path B: Queue-based dispatch via job_queue table (worker polls for jobs)
//
// Used for: Browser automation, OpenClaw tasks, any remote worker execution.

import crypto from 'crypto';

/**
 * OpenClaw HTTP adapter.
 * Sends execution packages via HTTP or queues them for worker pickup.
 */
export class OpenClawAdapter {
  constructor(worker) {
    this.worker = worker;
    this.timeout = 300000; // 5 min default for browser tasks
    this.db = null; // Set by UniversalAgentBridge for queue operations
  }

  /**
   * Execute an execution package via HTTP push or job queue.
   *
   * @param {object} execPkg - The execution_package portion
   * @returns {object} - { status, output, error, provider }
   */
  async execute(execPkg) {
    const httpUrl = this.worker.capabilities?.http_url;

    if (httpUrl) {
      try {
        return await this._executeViaHttp(httpUrl, execPkg);
      } catch (e) {
        // HTTP failed — fall through to queue if db is available
        console.warn(
          `[OpenClaw] HTTP dispatch failed (${e.message}), falling back to queue`
        );
        if (this.db) {
          return this._executeViaQueue(execPkg);
        }
        return {
          status: 'failed',
          error: `HTTP dispatch failed: ${e.message}`,
          provider: 'openclaw-http',
        };
      }
    }

    // No HTTP URL — use queue path
    if (this.db) {
      return this._executeViaQueue(execPkg);
    }

    return {
      status: 'failed',
      error:
        'No http_url in worker capabilities and no database connection for queue dispatch',
      provider: 'openclaw-http',
    };
  }

  /**
   * Path A: Direct HTTP push to a reachable worker.
   * POSTs a JSON-RPC envelope to the worker's HTTP endpoint.
   */
  async _executeViaHttp(url, execPkg) {
    const endpoint = url.endsWith('/') ? `${url}execute` : `${url}/execute`;
    const workerToken = this.worker.capabilities?.worker_token || '';

    const headers = {
      'Content-Type': 'application/json',
    };
    if (workerToken) {
      headers['Authorization'] = `Bearer ${workerToken}`;
    }

    const body = JSON.stringify({
      jsonrpc: '2.0',
      id: crypto.randomUUID(),
      method: 'execute',
      params: {
        capabilities_required: execPkg.capabilities_required,
        main_command: execPkg.main_command,
        pre_flight: execPkg.pre_flight || [],
        artifacts: execPkg.artifacts || {},
        browser_config: execPkg.browser_config || {},
      },
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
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

      const data = await response.json();

      // Normalize JSON-RPC response
      if (data.error) {
        return {
          status: 'failed',
          error: data.error.message || JSON.stringify(data.error),
          provider: 'openclaw-http',
        };
      }

      const result = data.result || data;
      return {
        status: result.success === false ? 'failed' : 'success',
        output: result.output || result,
        error: result.error || null,
        provider: 'openclaw-http',
        cost_usd: result.cost_usd,
        tokens_used: result.tokens_used,
        quality_score: result.quality_score,
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Path B: Queue-based dispatch via job_queue table.
   * Inserts a job, then polls for completion.
   */
  async _executeViaQueue(execPkg) {
    const jobId = crypto.randomUUID();
    const jobType =
      execPkg.capabilities_required?.[0] || 'openclaw.execute';
    const userId = this.worker.user_id || null;
    const workerId = this.worker.worker_id || null;

    // Insert job into queue
    await this.db.execute(
      `INSERT INTO job_queue
       (id, user_id, job_type, status, priority, payload, created_at)
       VALUES (?, ?, ?, 'pending', 5, ?, NOW())`,
      [jobId, userId, jobType, JSON.stringify({
        execution_package: {
          capabilities_required: execPkg.capabilities_required,
          main_command: execPkg.main_command,
          pre_flight: execPkg.pre_flight || [],
          artifacts: execPkg.artifacts || {},
          browser_config: execPkg.browser_config || {},
        },
        target_worker: workerId,
      })]
    );

    // Poll for completion
    const pollInterval = 2000; // 2 seconds
    const maxWait = this.timeout;
    const startTime = Date.now();

    while (Date.now() - startTime < maxWait) {
      const [rows] = await this.db.execute(
        'SELECT status, result, error_message FROM job_queue WHERE id = ?',
        [jobId]
      );

      if (rows.length === 0) {
        return {
          status: 'failed',
          error: 'Job disappeared from queue',
          provider: 'openclaw-queue',
        };
      }

      const job = rows[0];

      if (job.status === 'completed') {
        let result = null;
        try {
          result =
            typeof job.result === 'string'
              ? JSON.parse(job.result)
              : job.result;
        } catch {
          result = { raw: job.result };
        }

        return {
          status: 'success',
          output: result,
          error: null,
          provider: 'openclaw-queue',
          cost_usd: result?.cost_usd,
          tokens_used: result?.tokens_used,
          quality_score: result?.quality_score,
        };
      }

      if (job.status === 'failed') {
        return {
          status: 'failed',
          error: job.error_message || 'Job failed without error message',
          provider: 'openclaw-queue',
        };
      }

      // Still pending/assigned/running — wait and poll again
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    }

    // Timeout — return pending status so caller can check later
    return {
      status: 'pending',
      error: null,
      output: { job_id: jobId },
      provider: 'openclaw-queue',
    };
  }
}

export default OpenClawAdapter;
