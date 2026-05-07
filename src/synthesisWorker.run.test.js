/**
 * Unit tests for runSynthesisWorker function
 * S2-01 (Synthesis Worker v3) & S2-07 (Testing)
 */

// Mock dependencies before importing synthesisWorker
jest.mock('./utils/synthesisLogger.js', () => ({
  logSynthesisAttempt: jest.fn(),
}));

jest.mock('./utils/tasksMdSync.js', () => ({
  queueSync: jest.fn().mockResolvedValue({ success: true }),
}));

jest.mock('./lib/settings.js', () => ({
  getSettings: jest.fn(),
}));

jest.mock('./deduplicationEngine.js', () => {
  return jest.fn().mockImplementation(() => ({
    dedupAgainstExisting: jest
      .fn()
      .mockImplementation(async (db, entities) => entities), // no dedup
  }));
});

jest.mock('./contradictionResolver.js', () => {
  return jest.fn().mockImplementation(() => ({
    detectContradictions: jest.fn().mockResolvedValue([]),
  }));
});

import { runSynthesisWorker } from './synthesisWorker.js';
import { getSettings } from './lib/settings.js';
import { queueSync } from './utils/tasksMdSync.js';

describe('runSynthesisWorker', () => {
  let db;
  let aiCall;

  const defaultChat = {
    uri: 'chat:1',
    l0_raw: 'This is a short content for synthesis.',
    type: 'Chat',
    status: 'pending_synthesis',
    status_detail: 'captured',
    user_id: 'user1',
    metadata: {},
    created_at: new Date().toISOString(),
  };

  const mockAiResponse = (entities = []) => {
    const entitiesPayload = entities.map((ent) => ({
      title: ent.title,
      content: ent.content || '',
      base_type: ent.base_type || 'Note',
      confidence: ent.confidence ?? 0.8,
      metadata: ent.metadata || {},
      suggested_project: ent.suggested_project,
    }));
    return JSON.stringify({
      l1_summary: 'Generated summary',
      rel_entities: entitiesPayload,
      relationships: [],
      l2_insight: 'Generated insight',
    });
  };

  beforeEach(() => {
    db = {
      execute: jest.fn(),
    };
    aiCall = jest.fn();
    getSettings.mockReset();
    getSettings.mockResolvedValue({
      auto_approve_threshold_task: 0.9,
      auto_approve_threshold_note: 0.8,
      daily_cost_cap_usd: 5.0,
    });
    jest.clearAllMocks();
  });

  test('processes a single small Chat with one Task and auto-approves it', async () => {
    // Arrange
    db.execute
      .mockResolvedValueOnce([[defaultChat]]) // SELECT pending chats
      .mockResolvedValueOnce([{ today_cost: 0 }]) // cost sum query
      .mockResolvedValue([[]]); // all other queries (logs, updates, inserts)

    aiCall.mockResolvedValue(
      mockAiResponse([
        {
          title: 'Implement feature',
          content: 'Build the new feature',
          base_type: 'Task',
          confidence: 0.95,
          metadata: { priority: 'P0' },
        },
      ])
    );

    // Act
    const results = await runSynthesisWorker(db, { aiCall, dryRun: false });

    // Assert
    if (results.errors.length) {
      fail(`Synthesis worker errors: ${JSON.stringify(results.errors)}`);
    }
    expect(aiCall).toHaveBeenCalledTimes(1);
    expect(results.processed).toHaveLength(1);
    expect(results.processed[0].entities_extracted).toBe(1);
    expect(results.auto_approved).toBe(1);
    expect(results.review_required).toBe(0);
    // Verify task creation and rel_entity insert occurred (db.execute called multiple times)
    // The exact call count not checked, but we can check queueSync triggered for auto-approved task
    expect(queueSync).toHaveBeenCalled();
  });

  test('splits large content into multiple chunks and calls aiCall per chunk', async () => {
    // Arrange: Chat with multi-line content sufficiently large (> 2 chunks)
    const lines = Array.from(
      { length: 300 },
      (_, i) => `Line ${i} of content with some words.`
    );
    const longContent = lines.join('\n');
    const chat = { ...defaultChat, l0_raw: longContent };
    db.execute
      .mockResolvedValueOnce([[chat]]) // chats
      .mockResolvedValueOnce([{ today_cost: 0 }])
      .mockResolvedValue([[]]);

    // Mock aiCall to return a Note for every call
    aiCall.mockResolvedValue(
      mockAiResponse([
        {
          title: 'Chunk Note',
          content: '...',
          base_type: 'Note',
          confidence: 0.8,
        },
      ])
    );

    // Act
    const results = await runSynthesisWorker(db, { aiCall, dryRun: false });

    // Assert
    const callCount = aiCall.mock.calls.length;
    expect(callCount).toBeGreaterThan(1);
    // At least one entity should be extracted
    expect(results.processed).toHaveLength(1);
    expect(results.processed[0].entities_extracted).toBeGreaterThan(0);
  });

  test('respects auto-approve threshold from settings', async () => {
    // Set threshold high (1.0) so Task not auto-approved
    getSettings.mockResolvedValue({
      auto_approve_threshold_task: 1.0,
      daily_cost_cap_usd: 5.0,
    });

    db.execute
      .mockResolvedValueOnce([[defaultChat]])
      .mockResolvedValueOnce([{ today_cost: 0 }])
      .mockResolvedValue([[]]);

    aiCall.mockResolvedValue(
      mockAiResponse([
        {
          title: 'Review needed',
          content: 'Low confidence',
          base_type: 'Task',
          confidence: 0.8,
          metadata: {},
        },
      ])
    );

    const results = await runSynthesisWorker(db, { aiCall, dryRun: false });

    // No auto-approval; review required
    expect(results.auto_approved).toBe(0);
    expect(results.review_required).toBe(1);
    // queueSync should NOT be called (no auto-approved task)
    expect(queueSync).not.toHaveBeenCalled();
  });

  test('merges cross-chunk duplicates by title', async () => {
    // Create content that will split into exactly 2 chunks (two lines > 1500 chars each)
    const line1 = 'x'.repeat(1500);
    const line2 = 'y'.repeat(1500);
    const longContent = `${line1}\n${line2}`;
    const chat = { ...defaultChat, l0_raw: longContent };
    db.execute
      .mockResolvedValueOnce([[chat]])
      .mockResolvedValueOnce([{ today_cost: 0 }])
      .mockResolvedValue([[]]);

    // Both chunks return same title (duplicate across chunks), different content
    aiCall
      .mockResolvedValueOnce(
        mockAiResponse([
          {
            title: 'Shared Note',
            content: 'first part',
            base_type: 'Note',
            confidence: 0.8,
          },
        ])
      )
      .mockResolvedValueOnce(
        mockAiResponse([
          {
            title: 'Shared Note',
            content: 'second part',
            base_type: 'Note',
            confidence: 0.9,
          },
        ])
      );

    const results = await runSynthesisWorker(db, { aiCall, dryRun: false });

    // After cross-chunk merge, should have 1 entity and duplicates_found = 1
    expect(results.duplicates_found).toBe(1);
    expect(results.processed[0].entities_extracted).toBe(1);
  });

  test('skips batch when daily cost cap reached', async () => {
    db.execute
      .mockResolvedValueOnce([[defaultChat]])
      .mockResolvedValueOnce([{ today_cost: 5.0 }]); // already at cap

    const results = await runSynthesisWorker(db, { aiCall, dryRun: false });

    expect(results.skipped).toBe(1);
    expect(results.reason).toBe('cost_cap_reached');
    expect(aiCall).not.toHaveBeenCalled();
  });
});
