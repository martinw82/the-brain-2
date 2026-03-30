// api/executors/MCPAdapter.js — MCP HTTP adapter (Phase 2)
// Brain OS v2.2
//
// Speaks Model Context Protocol (JSON-RPC) over HTTP.
// Connects to MCP servers that expose tools via the standard tools/call method.
// Workers self-describe capabilities via tools/list.

import crypto from 'crypto';

/**
 * MCP adapter for workers exposing tools via Model Context Protocol.
 * Sends execution packages as MCP tools/call requests over HTTP.
 */
export class MCPAdapter {
  constructor(worker) {
    this.worker = worker;
    this.timeout = 300000; // 5 min default
    this.db = null; // Set by UniversalAgentBridge (unused here, kept for interface compat)
  }

  /**
   * Execute an execution package via MCP tools/call.
   *
   * @param {object} execPkg - The execution_package portion
   * @returns {object} - { status, output, error, provider }
   */
  async execute(execPkg) {
    const mcpUrl = this.worker.capabilities?.mcp_url;
    if (!mcpUrl) {
      return {
        status: 'failed',
        error: 'No mcp_url in worker capabilities',
        provider: 'mcp',
      };
    }

    const toolName = execPkg.capabilities_required?.[0] || 'execute';
    const workerToken = this.worker.capabilities?.worker_token || '';

    const body = JSON.stringify({
      jsonrpc: '2.0',
      id: crypto.randomUUID(),
      method: 'tools/call',
      params: {
        name: toolName,
        arguments: {
          command: execPkg.main_command,
          pre_flight: execPkg.pre_flight || [],
          artifacts: execPkg.artifacts || {},
          browser_config: execPkg.browser_config || {},
        },
      },
    });

    const headers = {
      'Content-Type': 'application/json',
    };
    if (workerToken) {
      headers['Authorization'] = `Bearer ${workerToken}`;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(mcpUrl, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text();
        return {
          status: 'failed',
          error: `MCP server returned HTTP ${response.status}: ${errorText}`,
          provider: 'mcp',
        };
      }

      const data = await response.json();

      // Handle JSON-RPC error
      if (data.error) {
        return {
          status: 'failed',
          error: data.error.message || JSON.stringify(data.error),
          provider: 'mcp',
        };
      }

      // MCP tools/call result contains content array
      const result = data.result || {};
      const content = result.content || [];
      const textContent = content
        .filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join('\n');
      const isError = result.isError === true;

      return {
        status: isError ? 'failed' : 'success',
        output: {
          text: textContent,
          content,
          raw: result,
        },
        error: isError ? textContent : null,
        provider: 'mcp',
        cost_usd: result.cost_usd,
        tokens_used: result.tokens_used,
        quality_score: result.quality_score,
      };
    } catch (e) {
      if (e.name === 'AbortError') {
        return {
          status: 'failed',
          error: `MCP request timed out after ${this.timeout}ms`,
          provider: 'mcp',
        };
      }
      return {
        status: 'failed',
        error: `MCP connection failed: ${e.message}`,
        provider: 'mcp',
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Discover tools available on the MCP server.
   * Useful for worker capability registration.
   *
   * @returns {object[]} - Array of tool definitions
   */
  async listTools() {
    const mcpUrl = this.worker.capabilities?.mcp_url;
    if (!mcpUrl) return [];

    const workerToken = this.worker.capabilities?.worker_token || '';
    const headers = { 'Content-Type': 'application/json' };
    if (workerToken) {
      headers['Authorization'] = `Bearer ${workerToken}`;
    }

    try {
      const response = await fetch(mcpUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: crypto.randomUUID(),
          method: 'tools/list',
          params: {},
        }),
      });

      if (!response.ok) return [];

      const data = await response.json();
      return data.result?.tools || [];
    } catch {
      return [];
    }
  }
}

export default MCPAdapter;
