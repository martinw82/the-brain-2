/**
 * W1 Phase: Working Workflows Tests
 */

import { workflowInstances, workflows } from '../api.js';

global.fetch = jest.fn();

describe('W1: Working Workflows', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  describe('YouTube Pipeline (W1-01)', () => {
    it('should verify video-auto-pipeline template', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          template: { id: 'video-auto-pipeline' },
          validation: { valid: true },
        }),
      });

      const result = await workflowInstances.verifyTemplate(
        'video-auto-pipeline'
      );
      expect(result.template).toBeDefined();
    });

    it('should create asset on workflow complete', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ created: 'asset:123', outputs: [] }),
      });

      const result = await workflowInstances.completeWorkflow(
        'inst-1',
        'video-auto-pipeline'
      );
      expect(result.created).toMatch(/^asset:/);
    });
  });

  describe('Content Factory (W1-02)', () => {
    it('should verify content-factory template', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ template: { id: 'content-factory' } }),
      });

      const result = await workflowInstances.verifyTemplate('content-factory');
      expect(result.template).toBeDefined();
    });
  });

  describe('Competition Hunter (W1-03)', () => {
    it('should verify competition-batch-submit template', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ template: { id: 'competition-batch-submit' } }),
      });

      const result = await workflowInstances.verifyTemplate(
        'competition-batch-submit'
      );
      expect(result.template).toBeDefined();
    });
  });

  describe('Workflow Metrics (W1-04)', () => {
    it('should list workflow instances with metrics', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          instances: [
            { id: 'inst-1', status: 'complete', created_at: '2026-04-22' },
          ],
        }),
      });

      const result = await workflowInstances.list({ status: 'complete' });
      expect(result.instances).toHaveLength(1);
    });

    it('should start workflow with tracking', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          instance: {
            id: 'new',
            status: 'running',
            template_id: 'video-auto-pipeline',
          },
        }),
      });

      const result = await workflowInstances.start(
        'video-auto-pipeline',
        'default',
        { topic: 'test' }
      );
      expect(result.instance.status).toBe('running');
    });
  });
});
