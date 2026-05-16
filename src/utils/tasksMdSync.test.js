/**
 * Unit tests for src/utils/tasksMdSync.js
 * S2-04 & S2-07 — TASKS.md bidirectional sync
 */

import {
  generateTasksMarkdown,
  parseTaskLine,
  parseTasksMarkdown,
} from './tasksMdSync.js';

describe('tasksMdSync', () => {
  describe('generateTasksMarkdown', () => {
    it('should generate markdown with pending, active, completed sections sorted by priority', () => {
      const now = new Date().toISOString();
      const tasks = [
        {
          id: 't3',
          title: 'Low priority task',
          priority: 'low',
          status: 'pending',
          assignee_type: 'human',
          assignee_id: 'user1',
          created_at: now,
        },
        {
          id: 't2',
          title: 'High priority task',
          priority: 'high',
          status: 'pending',
          assignee_type: 'human',
          assignee_id: 'user1',
          created_at: now,
        },
        {
          id: 't1',
          title: 'Critical task',
          priority: 'critical',
          status: 'pending',
          assignee_type: 'human',
          assignee_id: 'user1',
          created_at: now,
        },
        {
          id: 't4',
          title: 'Completed task',
          priority: 'medium',
          status: 'complete',
          assignee_type: 'human',
          assignee_id: 'user1',
          created_at: now,
        },
        {
          id: 't5',
          title: 'In progress task',
          priority: 'medium',
          status: 'in_progress',
          assignee_type: 'human',
          assignee_id: 'user1',
          created_at: now,
        },
      ];

      const md = generateTasksMarkdown(tasks);

      expect(md).toContain('## Pending');
      expect(md).toContain('## Active');
      expect(md).toContain('## Completed');

      // Generated lines do not have leading dash; they start with '[ ]'
      const pendingLines = md
        .split('\n')
        .filter((l) => l.trim().startsWith('- ['));
      // The first pending item should be critical
      expect(pendingLines[0]).toContain('**P0** Critical task');
      expect(pendingLines[1]).toContain('**P0** High priority task');
      expect(pendingLines[2]).toContain('**P2** Low priority task');
      // Active section: in progress
      expect(md).toMatch(/## Active[\s\S]*?\[~\] \*\*P1\*\* In progress task/);
      // Completed: should appear
      expect(md).toMatch(/## Completed[\s\S]*?\[x\] \*\*P1\*\* Completed task/);
    });

    it('should include task ID suffix', () => {
      const tasks = [
        {
          id: 'abc-123',
          title: 'Task with ID',
          priority: 'medium',
          status: 'pending',
          assignee_type: 'human',
          assignee_id: 'user',
          created_at: new Date().toISOString(),
        },
      ];
      const md = generateTasksMarkdown(tasks);
      expect(md).toContain('#task-abc-123');
    });

    it('should format brain assignee with emoji', () => {
      const tasks = [
        {
          id: 'b1',
          title: 'Brain task',
          priority: 'high',
          status: 'pending',
          assignee_type: 'brain',
          assignee_id: 'brain',
          created_at: new Date().toISOString(),
        },
      ];
      const md = generateTasksMarkdown(tasks);
      expect(md).toContain('🧠');
    });

    it('should format agent assignee with robot emoji and id', () => {
      const tasks = [
        {
          id: 'a1',
          title: 'Agent task',
          priority: 'medium',
          status: 'pending',
          assignee_type: 'agent',
          assignee_id: 'agent-xyz',
          created_at: new Date().toISOString(),
        },
      ];
      const md = generateTasksMarkdown(tasks);
      expect(md).toContain('🤖agent-xyz');
    });
  });

  describe('parseTaskLine', () => {
    it('should parse a complete task line', () => {
      const line =
        '- [ ] **P0** Fix login bug — @joe — #task-550e8400-e29b-41d4-a716-446655440000';
      const parsed = parseTaskLine(line);
      expect(parsed).toEqual({
        checkbox: ' ',
        priority: 'P0',
        title: 'Fix login bug',
        assignee: '@joe',
        taskId: '550e8400-e29b-41d4-a716-446655440000',
      });
    });

    it('should parse without assignee', () => {
      const line = '- [x] **P2** Write docs — #task-123';
      const parsed = parseTaskLine(line);
      expect(parsed.checkbox).toBe('x');
      expect(parsed.priority).toBe('P2');
      expect(parsed.title).toBe('Write docs');
      expect(parsed.assignee).toBeNull();
      expect(parsed.taskId).toBe('123');
    });

    it('should parse brain assignee', () => {
      const line =
        '- [~] **P1** Refactor — 🧠 — #task-550e8400-e29b-41d4-a716-446655440000';
      const parsed = parseTaskLine(line);
      expect(parsed.checkbox).toBe('~');
      expect(parsed.assignee).toBe('🧠');
    });

    it('should parse agent assignee', () => {
      const line =
        '- [ ] **P0** Deploy — 🤖deploy-bot — #task-550e8400-e29b-41d4-a716-446655440000';
      const parsed = parseTaskLine(line);
      expect(parsed.assignee).toBe('🤖deploy-bot');
    });

    it('should return null for malformed line', () => {
      const line = 'This is not a task line';
      expect(parseTaskLine(line)).toBeNull();
    });
  });

  describe('parseTasksMarkdown', () => {
    it('should parse a full markdown document into sections', () => {
      const md = `# Tasks — Auto-generated from REL
## Pending
- [ ] **P0** Task A — #task-11111111-1111-1111-1111-111111111111
- [ ] **P1** Task B — #task-22222222-2222-2222-2222-222222222222

## Active
- [~] **P0** Task C — #task-33333333-3333-3333-3333-333333333333

## Completed
- [x] **P2** Task D — #task-44444444-4444-4444-4444-444444444444
`;
      const parsed = parseTasksMarkdown(md);
      expect(parsed.pending).toHaveLength(2);
      expect(parsed.pending[0].title).toBe('Task A');
      expect(parsed.pending[0].priority).toBe('P0');
      expect(parsed.active).toHaveLength(1);
      expect(parsed.complete).toHaveLength(1);
    });

    it('should also recognize "## Complete" as completed section', () => {
      const md = `## Complete
- [x] **P1** Old done — #task-550e8400-e29b-41d4-a716-446655440000`;
      const parsed = parseTasksMarkdown(md);
      expect(parsed.complete).toHaveLength(1);
    });
  });

  // Additional tests could cover syncFunctions with mock DB, but core parsing is covered.
});
