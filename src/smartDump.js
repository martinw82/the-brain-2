/**
 * Smart Dump - Dual-Mode Data Ingestion with Cost Guard
 * Phase 09-02
 *
 * Processor Alpha (Structural): Maps directory trees to part_of links
 * Processor Beta (Distiller): Sliding window synthesis for high-noise logs
 * Pre-flight: Cost estimation before LLM calls
 */

import { createNode, linkNodes } from './entityGraph.js';
import { STANDARD_FOLDERS } from './utils/constants.js';

// Configuration defaults
const DEFAULT_MAX_CHUNK_SIZE = parseInt(process.env.MAX_CHUNK_SIZE) || 4000;
const DEFAULT_TOKEN_BUDGET = parseInt(process.env.TOKEN_BUDGET) || 100000;

/**
 * Get standard folder mappings for REL mapping
 * Maps folder IDs to REL type + tags
 */
export function getStandardFolderMappings() {
  const mappings = {};
  for (const folder of STANDARD_FOLDERS) {
    const id = folder.id;
    if (id === 'content-assets') {
      mappings[id] = { type: 'Asset', tags: ['content', 'document'] };
    } else if (id === 'design-assets') {
      mappings[id] = { type: 'Asset', tags: ['design', 'creative'] };
    } else if (id === 'marketing') {
      mappings[id] = { type: 'Asset', tags: ['marketing', 'campaign'] };
    } else if (id === 'code-modules') {
      mappings[id] = { type: 'Asset', tags: ['code', 'module'] };
    } else if (id === 'analytics') {
      mappings[id] = { type: 'Asset', tags: ['data', 'metrics'] };
    } else if (id === 'project-artifacts') {
      mappings[id] = { type: 'Asset', tags: ['project', 'planning'] };
    } else if (id === 'infrastructure' || id === 'system') {
      mappings[id] = { type: 'Asset', tags: ['config', 'system'] };
    } else {
      mappings[id] = { type: 'Asset', tags: [id] };
    }
  }
  return mappings;
}

/**
 * Processor Alpha: Structural - Map directory tree to REL part_of links
 *
 * @param {object} db - Database connection
 * @param {string} projectId - Project URI
 * @param {object} directoryTree - Directory structure { path: { files: [], dirs: {} } }
 * @param {object} options - { includeDefaults: true }
 * @returns {Promise<object>} - { links: [], entities: [] }
 */
export async function structuralDump(
  db,
  projectId,
  directoryTree,
  options = {}
) {
  const includeDefaults = options.includeDefaults !== false;
  const folderMappings = getStandardFolderMappings();
  const results = { entities: [], links: [] };

  // Recursively map directory tree
  async function mapTree(node, parentUri = null, depth = 0) {
    const nodePath = node.path || '';
    const nodeName = nodePath.split('/').pop() || nodePath;

    // Determine folder type from standard folders or default
    let folderType = 'Asset';
    let folderTags = ['folder'];

    if (includeDefaults) {
      const mapping = folderMappings[nodeName.toLowerCase()];
      if (mapping) {
        folderType = mapping.type;
        folderTags = [...folderTags, ...mapping.tags];
      }
    }

    // Create entity for this folder
    const folderUri = `${projectId}/${nodePath}`;
    try {
      const entity = await createNode(
        db,
        folderUri,
        folderType,
        'project',
        'episodic',
        { path: nodePath, depth }
      );
      results.entities.push(entity);

      // Link to parent
      if (parentUri) {
        await linkNodes(db, parentUri, folderUri, 'part_of');
        results.links.push({
          source: parentUri,
          target: folderUri,
          type: 'part_of',
        });
      }

      // Process files in this folder
      for (const file of node.files || []) {
        const fileUri = `${folderUri}/${file.name}`;
        const fileExt = file.name.split('.').pop() || '';

        let fileType = 'file';
        if (['md', 'txt', 'doc'].includes(fileExt)) fileType = 'document';
        else if (['js', 'ts', 'py'].includes(fileExt)) fileType = 'code';
        else if (['json', 'yaml', 'yml'].includes(fileExt)) fileType = 'config';

        const fileEntity = await createNode(
          db,
          fileUri,
          fileType,
          'project',
          'episodic',
          { name: file.name, size: file.size }
        );
        results.entities.push(fileEntity);

        await linkNodes(db, folderUri, fileUri, 'part_of');
        results.links.push({
          source: folderUri,
          target: fileUri,
          type: 'part_of',
        });
      }

      // Recurse into subdirectories
      for (const [subDirName, subDir] of Object.entries(node.dirs || {})) {
        await mapTree(
          {
            ...subDir,
            path: nodePath ? `${nodePath}/${subDirName}` : subDirName,
          },
          folderUri,
          depth + 1
        );
      }
    } catch (e) {
      // Entity may already exist - skip
      console.log(`SmartDump: Skipping ${folderUri}: ${e.message}`);
    }
  }

  await mapTree(directoryTree);
  return results;
}

/**
 * Estimate tokens in content
 */
export function estimateTokens(content) {
  return Math.ceil(content.length / 4);
}

/**
 * Estimate cost based on model pricing
 * @param {number} tokenCount - Number of tokens
 * @param {string} model - Model name (gpt-4, claude-3, etc.)
 */
export function estimateCost(tokenCount, model = 'gpt-4') {
  const pricing = {
    'gpt-4': { input: 0.03, output: 0.06 }, // per 1K tokens
    'gpt-4-turbo': { input: 0.01, output: 0.03 },
    'claude-3-opus': { input: 0.015, output: 0.075 },
    'claude-3-sonnet': { input: 0.003, output: 0.015 },
  };
  const modelPricing = pricing[model] || pricing['gpt-4'];
  return {
    estimatedTokens: tokenCount,
    estimatedInputCost: (tokenCount / 1000) * modelPricing.input,
    estimatedOutputCost: (tokenCount / 1000) * modelPricing.output,
    model,
  };
}

/**
 * Processor Beta: Distiller - Sliding window synthesis
 *
 * @param {object} db - Database connection
 * @param {string} content - High-noise content to synthesize
 * @param {object} options - { maxChunkSize, tokenBudget, onChunk }
 * @returns {Promise<object>} - { summary, entities: [], confidence }
 */
export async function distillerDump(db, content, options = {}) {
  const maxChunkSize = options.maxChunkSize || DEFAULT_MAX_CHUNK_SIZE;
  const tokenBudget = options.tokenBudget || DEFAULT_TOKEN_BUDGET;
  const onChunk = options.onChunk;

  const tokens = estimateTokens(content);

  // Under budget check
  if (tokens > tokenBudget) {
    throw new Error(
      `Content exceeds token budget (${tokens} > ${tokenBudget}). Use pre-flight estimate first.`
    );
  }

  // Simple sliding window - in real implementation would call LLM
  const chunks = [];
  const chunkSize = maxChunkSize * 4; // chars

  for (let i = 0; i < content.length; i += chunkSize) {
    const chunk = content.substring(i, i + chunkSize);
    chunks.push({
      text: chunk,
      index: chunks.length,
      tokens: estimateTokens(chunk),
    });
    if (onChunk) await onChunk(chunks.length, chunk);
  }

  // Merge summaries (placeholder - would use LLM in production)
  const summary =
    chunks.length > 1
      ? `Synthesized from ${chunks.length} chunks (${tokens} tokens)`
      : content.substring(0, 200);

  return {
    summary,
    chunkCount: chunks.length,
    estimatedTokens: tokens,
    entities: [], // Would extract entities via LLM
    confidence: tokens < 1000 ? 'high' : 'medium',
  };
}

/**
 * Pre-flight cost estimation
 * Call this BEFORE running distiller to get user confirmation
 */
export function preFlightEstimate(content, options = {}) {
  const tokens = estimateTokens(content);
  const maxChunkSize = options.maxChunkSize || DEFAULT_MAX_CHUNK_SIZE;
  const tokenBudget = options.tokenBudget || DEFAULT_TOKEN_BUDGET;
  const model = options.model || 'gpt-4';

  const chunks = Math.ceil(tokens / (maxChunkSize / 4));
  const cost = estimateCost(tokens, model);

  return {
    contentLength: content.length,
    estimatedTokens: tokens,
    estimatedChunks: chunks,
    withinBudget: tokens <= tokenBudget,
    tokenBudget,
    ...cost,
    message:
      tokens > tokenBudget
        ? `EXCEEDS BUDGET: $${(cost.estimatedInputCost + cost.estimatedOutputCost).toFixed(4)}`
        : `OK: $${(cost.estimatedInputCost + cost.estimatedOutputCost).toFixed(4)}`,
  };
}
