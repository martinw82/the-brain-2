/**
 * Workflow Tests
 * Tests for workflow E2E functionality including W1 plans
 */

import { workflowInstances, workflows } from '../api.js';

global.fetch = jest.fn();

describe('Workflow E2E', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  describe('workflowInstances.verifyTemplate', () => {
    it('should verify workflow template exists', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          template: { id: 'video-auto-pipeline', steps: [] },
          validation: { valid: true },
          in_database: false,
        }),
      });

      const result = await workflowInstances.verifyTemplate(
        'video-auto-pipeline'
      );

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=verify-template'),
        expect.any(Object)
      );
      expect(result.template).toBeDefined();
    });

    it('should handle missing template', async () => {
      fetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ error: 'Template not found' }),
      });

      await expect(
        workflowInstances.verifyTemplate('nonexistent')
      ).rejects.toThrow();
    });
  });

  describe('workflowInstances.completeWorkflow', () => {
    it('should create asset on workflow complete', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          created: 'asset:123-456',
          outputs: ['file:///output.txt'],
        }),
      });

      const result = await workflowInstances.completeWorkflow(
        'instance-123',
        'video-auto-pipeline'
      );

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=workflow-complete'),
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('workflow_instance_id'),
        })
      );
      expect(result.created).toMatch(/^asset:/);
    });
  });

  describe('workflowInstances.list', () => {
    it('should list workflow instances', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          instances: [
            { id: 'inst-1', status: 'running' },
            { id: 'inst-2', status: 'complete' },
          ],
        }),
      });

      const result = await workflowInstances.list();

      expect(result.instances).toHaveLength(2);
    });

    it('should filter by project', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ instances: [] }),
      });

      await workflowInstances.list({ project_id: 'default' });

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('project_id=default'),
        expect.any(Object)
      );
    });
  });

  describe('workflowInstances.start', () => {
    it('should start workflow with template', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          instance: { id: 'new-instance', status: 'running' },
        }),
      });

      const result = await workflowInstances.start(
        'video-auto-pipeline',
        'default',
        { topic: 'AI productivity' }
      );

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=workflow-instances'),
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('video-auto-pipeline'),
        })
      );
      expect(result.instance.status).toBe('running');
    });
  });

  describe('workflows.list', () => {
    it('should list available templates', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          templates: [
            { id: 'video-auto-pipeline', name: 'Video Pipeline' },
            { id: 'quick-video', name: 'Quick Video' },
          ],
        }),
      });

      const result = await workflows.list();

      expect(result.templates).toHaveLength(2);
    });
  });
});
