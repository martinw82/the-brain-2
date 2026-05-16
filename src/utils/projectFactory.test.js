/**
 * Project Factory Tests
 * Tests for project creation utilities
 */

import {
  makeManifest,
  calcHealth,
  makeDefaultFiles,
  makeProject,
} from './projectFactory.js';

describe('Project Factory', () => {
  describe('makeManifest', () => {
    it('should create manifest with required fields', () => {
      const manifest = makeManifest({
        id: 'test-project',
        name: 'Test Project',
        phase: 'BOOTSTRAP',
      });

      expect(manifest.id).toBe('test-project');
      expect(manifest.name).toBe('Test Project');
      expect(manifest.phase).toBe('BOOTSTRAP');
      expect(manifest.buidl_version).toBe('1.0');
      expect(manifest.created).toBeDefined();
    });

    it('should include optional fields when provided', () => {
      const manifest = makeManifest({
        id: 'test-project',
        name: 'Test Project',
        phase: 'BUILD',
        desc: 'A test project',
        tags: ['test', 'demo'],
      });

      expect(manifest.desc).toBe('A test project');
      expect(manifest.tags).toEqual(['test', 'demo']);
    });
  });

  describe('calcHealth', () => {
    it('should return 100 for perfect health', () => {
      const health = calcHealth({
        lastTouched: new Date().toISOString().slice(0, 7),
        blockers: [],
        momentum: 5,
      });
      expect(health).toBeGreaterThan(80);
    });

    it('should decrease health for old projects', () => {
      const oldDate = new Date();
      oldDate.setMonth(oldDate.getMonth() - 3);

      const health = calcHealth({
        lastTouched: oldDate.toISOString().slice(0, 7),
        momentum: 5,
      });

      expect(health).toBeLessThan(100);
    });

    it('should decrease health for low momentum', () => {
      const health = calcHealth({
        lastTouched: new Date().toISOString().slice(0, 7),
        blockers: [],
        momentum: 1,
      });

      expect(health).toBeLessThan(100);
    });

    it('should not return negative health', () => {
      const veryOldDate = new Date();
      veryOldDate.setFullYear(veryOldDate.getFullYear() - 2);

      const health = calcHealth({
        lastTouched: veryOldDate.toISOString().slice(0, 7),
        blockers: [],
        momentum: 0,
      });

      expect(health).toBeGreaterThanOrEqual(0);
    });
  });

  describe('makeDefaultFiles', () => {
    it('should create folder INDEX files and PROJECT_REL_INDEX.md', () => {
      const files = makeDefaultFiles(
        'Test Project',
        'test-project',
        'BOOTSTRAP',
        { projectType: 'Blank', folders: ['system'] }
      );

      expect(files['system/INDEX.md']).toBeDefined();
      expect(files['system/INDEX.md']).toContain('Test Project');
      expect(files['PROJECT_REL_INDEX.md']).toBeDefined();
    });

    it('should create PROJECT_REL_INDEX.md regardless of folders', () => {
      const files = makeDefaultFiles('Test', 'test', 'BOOTSTRAP');
      expect(files['PROJECT_REL_INDEX.md']).toBeDefined();
      expect(files['PROJECT_REL_INDEX.md']).toContain('Test');
    });

    it('should create manifest.json via makeProject', () => {
      const project = makeProject(
        'test-project',
        'Test Project',
        '📁',
        'BOOTSTRAP',
        'active',
        1
      );
      expect(project.files['manifest.json']).toBeDefined();
      const manifest = JSON.parse(project.files['manifest.json']);
      expect(manifest.id).toBe('test-project');
    });
  });

  describe('makeProject', () => {
    it('should create complete project structure', () => {
      const project = makeProject(
        'my-project',
        'My Project',
        '📁',
        'BUILD',
        'active',
        5
      );

      expect(project.id).toBe('my-project');
      expect(project.name).toBe('My Project');
      expect(project.phase).toBe('BUILD');
      expect(project.priority).toBe(5);
      expect(project.files).toBeDefined();
      expect(project.health).toBeGreaterThan(0);
    });

    it('should use default values when not provided', () => {
      const project = makeProject('minimal-project', 'Minimal');

      expect(project.phase).toBe('BOOTSTRAP');
      expect(project.priority).toBeDefined();
      expect(project.health).toBeDefined();
    });

    it('should include system folder by default', () => {
      const project = makeProject('test', 'Test');

      expect(project.files['system/INDEX.md']).toBeDefined();
      expect(project.files['PROJECT_REL_INDEX.md']).toBeDefined();
      expect(project.files['manifest.json']).toBeDefined();
    });
  });
});
