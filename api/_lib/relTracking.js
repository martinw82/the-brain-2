// api/_lib/relTracking.js — Shared REL entity registration for pipeline outputs

/**
 * Register output files in the REL entity graph.
 * Called by both agent-execute.js (serverless path) and worker.js (worker path).
 *
 * @param {object} db - Database connection
 * @param {object} params
 * @param {Array} params.files - Array of { path, content_type?, asset_class? }
 * @param {string} params.projectId - Project ID
 * @param {string|number} params.taskId - Task ID (optional)
 * @param {string} params.workflowInstanceId - Workflow instance ID (optional)
 * @param {string} params.createdBy - Who created: 'agent:agent-id' or 'worker:worker-id'
 * @returns {string[]} Array of registered brain:// URIs
 */
export async function registerOutputFiles(
  db,
  { files, projectId, taskId, workflowInstanceId, createdBy }
) {
  const registeredUris = [];

  for (const file of files) {
    const fileUri = `brain://project/${projectId}/file/${file.path}`;

    try {
      // Create REL entity node
      await db.execute(
        `INSERT INTO rel_entities (uri, type, status, scope, metadata)
         VALUES (?, 'file', 'complete', 'project', ?)
         ON DUPLICATE KEY UPDATE status = 'complete', metadata = VALUES(metadata), updated_at = NOW()`,
        [
          fileUri,
          JSON.stringify({
            content_type: file.content_type || 'text/markdown',
            asset_class: inferAssetClass(file.path),
            pipeline_run: workflowInstanceId || null,
            created_by: createdBy,
          }),
        ]
      );

      // Link: file → task (generated_by)
      if (taskId) {
        await db.execute(
          `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type, confidence)
           VALUES (?, ?, 'generated_by', 1.0)
           ON DUPLICATE KEY UPDATE confidence = 1.0`,
          [fileUri, `brain://task/${taskId}`]
        );
      }

      // Link: file → project (part_of)
      await db.execute(
        `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type, confidence)
         VALUES (?, ?, 'part_of', 1.0)
         ON DUPLICATE KEY UPDATE confidence = 1.0`,
        [fileUri, `brain://project/${projectId}`]
      );

      // Link: file → workflow instance (output_from)
      if (workflowInstanceId) {
        await db.execute(
          `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type, confidence)
           VALUES (?, ?, 'output_from', 1.0)
           ON DUPLICATE KEY UPDATE confidence = 1.0`,
          [fileUri, `brain://workflow/${workflowInstanceId}`]
        );
      }

      registeredUris.push(fileUri);
    } catch (e) {
      console.error(`[REL] Registration failed for ${fileUri}:`, e.message);
      registeredUris.push(fileUri); // Track URI even if REL fails
    }
  }

  return registeredUris;
}

/**
 * Apply agent/worker-provided metadata (tags, decisions, review flags) to a file's REL entity.
 *
 * @param {object} db - Database connection
 * @param {string} fileUri - brain:// URI of the file
 * @param {object} metadata - { tags?, decisions?, metrics?, review_flags? }
 */
export async function applyFileMetadata(db, fileUri, metadata) {
  if (!metadata) return;

  try {
    // Tags → rel_entity_tags
    if (metadata.tags && Array.isArray(metadata.tags)) {
      for (const tag of metadata.tags) {
        await db.execute(
          `INSERT INTO rel_entity_tags (uri, tag, inherited)
           VALUES (?, ?, FALSE)
           ON DUPLICATE KEY UPDATE inherited = FALSE`,
          [fileUri, tag]
        );
      }
    }

    // Decisions + metrics + review_flags → merge into rel_entities.metadata
    if (metadata.decisions || metadata.metrics || metadata.review_flags) {
      const [rows] = await db.execute(
        'SELECT metadata FROM rel_entities WHERE uri = ?',
        [fileUri]
      );

      let existing = {};
      if (rows.length > 0 && rows[0].metadata) {
        existing =
          typeof rows[0].metadata === 'string'
            ? JSON.parse(rows[0].metadata)
            : rows[0].metadata;
      }

      const merged = {
        ...existing,
        decisions: metadata.decisions || existing.decisions || [],
        metrics: metadata.metrics || existing.metrics || {},
        review_flags: metadata.review_flags || existing.review_flags || [],
      };

      await db.execute(
        'UPDATE rel_entities SET metadata = ?, updated_at = NOW() WHERE uri = ?',
        [JSON.stringify(merged), fileUri]
      );
    }
  } catch (e) {
    console.error(
      `[REL] Metadata application failed for ${fileUri}:`,
      e.message
    );
  }
}

/**
 * Infer memory type from file path for REL metadata.
 */
function inferAssetClass(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.includes('research')) return 'research';
  if (lower.includes('script')) return 'script';
  if (lower.includes('storyboard')) return 'storyboard';
  if (lower.includes('keyword')) return 'keywords';
  if (lower.includes('thumbnail')) return 'thumbnail';
  if (lower.match(/\.(mp4|webm|mov)$/)) return 'video';
  if (lower.match(/\.(mp3|wav|ogg)$/)) return 'audio';
  if (lower.match(/\.(png|jpg|jpeg|webp|svg)$/)) return 'image';
  return 'document';
}

/**
 * Infer memory type from file path for REL entity classification.
 */
function inferMemoryType(filePath, overrideMemoryType) {
  if (overrideMemoryType) return overrideMemoryType;
  if (filePath.includes('PROJECT_OVERVIEW')) return 'semantic';
  if (filePath.includes('DEVLOG')) return 'episodic';
  if (filePath.includes('TASKS')) return 'policy';
  if (filePath.includes('SYSTEM_INDEX')) return 'semantic';
  if (filePath.startsWith('system/')) return 'policy';
  if (filePath.startsWith('tools/')) return 'procedural';
  return 'semantic';
}

/**
 * Infer auto-tags from file path.
 */
function inferAutoTags(filePath) {
  if (filePath.includes('PROJECT_OVERVIEW')) return ['guideline', 'core'];
  if (filePath.includes('DEVLOG')) return ['log'];
  if (filePath.includes('TASKS')) return ['tracking'];
  if (filePath.includes('SYSTEM_INDEX')) return ['system', 'index'];
  if (filePath.startsWith('system/')) return ['config'];
  if (filePath.startsWith('tools/')) return ['utility'];
  return [];
}

/**
 * Register a file in the REL entity graph.
 * Called by files.js, staging.js, and projects.js when files are created.
 *
 * @param {object} db - Database connection
 * @param {object} params
 * @param {string} params.projectId - Project ID
 * @param {string} params.filePath - File path relative to project (no leading slash)
 * @param {string} params.type - Entity type (default: 'file')
 * @param {string} params.memoryType - Override for memory_type classification
 * @param {object} params.metadata - Additional metadata to store on the entity
 * @returns {string} The created brain:// URI
 */
export async function ensureFileEntity(
  db,
  { projectId, filePath, type = 'file', memoryType, metadata = {} }
) {
  // Build URI: brain://{projectId}/{filePath} — no leading slash on filePath
  const uri = `brain://${projectId}/${filePath}`;
  const projectUri = `brain://project/${projectId}`;

  const resolvedMemoryType = inferMemoryType(filePath, memoryType);
  const autoTags = inferAutoTags(filePath);

  // Upsert entity — ON DUPLICATE KEY so re-calling is always safe
  await db.execute(
    `INSERT INTO rel_entities (uri, type, status, scope, memory_type, metadata)
     VALUES (?, ?, 'complete', 'project', ?, ?)
     ON DUPLICATE KEY UPDATE
       status = 'complete',
       memory_type = COALESCE(memory_type, VALUES(memory_type)),
       metadata = VALUES(metadata),
       updated_at = NOW()`,
    [uri, type, resolvedMemoryType, JSON.stringify(metadata)]
  );

  // Create part_of link to project entity
  await db.execute(
    `INSERT INTO rel_entity_links (source_uri, target_uri, relation_type, confidence)
     VALUES (?, ?, 'part_of', 1.0)
     ON DUPLICATE KEY UPDATE confidence = 1.0`,
    [uri, projectUri]
  );

  // Apply auto-tags to rel_entity_tags
  for (const tag of autoTags) {
    await db.execute(
      `INSERT INTO rel_entity_tags (uri, tag, inherited)
       VALUES (?, ?, FALSE)
       ON DUPLICATE KEY UPDATE inherited = FALSE`,
      [uri, tag]
    );
  }

  return uri;
}
