/**
 * Tests for genericWorkflowRunner
 * S1-01 Step 2: loadWorkflow() test
 */

import {
  loadWorkflow,
  validateWorkflow,
  WorkflowError,
  WorkflowNotFoundError,
  WorkflowLoadError,
  WorkflowParseError,
  WorkflowValidationError,
  ContractViolationError,
  StepExecutionError
} from './genericWorkflowRunner.js';

// Mock fetch for testing
global.fetch = jest.fn();

describe('loadWorkflow', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  test('loads flat format workflow correctly', async () => {
    const mockWorkflow = {
      id: 'test-workflow',
      name: 'Test Workflow',
      steps: [{ id: 'step1', sop: 'Do something' }]
    };
    
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockWorkflow
    });
    
    const result = await loadWorkflow('test-workflow');
    
    expect(result.id).toBe('test-workflow');
    expect(result.steps).toHaveLength(1);
    expect(fetch).toHaveBeenCalledWith('/agents/workflows/test-workflow.json');
  });

  test('loads wrapped format workflow correctly', async () => {
    const mockData = {
      workflows: [
        {
          id: 'video-auto-pipeline',
          name: 'YouTube Pipeline',
          steps: [{ id: 'research', sop: 'Research topic' }]
        }
      ]
    };
    
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockData
    });
    
    const result = await loadWorkflow('video-auto-pipeline');
    
    expect(result.id).toBe('video-auto-pipeline');
    expect(result.name).toBe('YouTube Pipeline');
    expect(result.steps).toHaveLength(1);
  });

  test('throws WorkflowNotFoundError for 404 response', async () => {
    fetch.mockResolvedValueOnce({
      ok: false,
      status: 404
    });
    
    await expect(loadWorkflow('missing-workflow')).rejects.toThrow(WorkflowNotFoundError);
  });

  test('throws WorkflowParseError for invalid JSON', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => { throw new SyntaxError('Unexpected token'); }
    });
    
    await expect(loadWorkflow('bad-json')).rejects.toThrow(WorkflowParseError);
  });

  test('throws WorkflowNotFoundError when workflow id not in wrapped file', async () => {
    const mockData = {
      workflows: [
        { id: 'other-workflow', name: 'Other', steps: [] }
      ]
    };
    
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockData
    });
    
    await expect(loadWorkflow('video-auto-pipeline')).rejects.toThrow(WorkflowNotFoundError);
  });
});

describe('validateWorkflow', () => {
  test('validates workflow with steps array', () => {
    const workflow = {
      id: 'test',
      steps: [
        { id: 'step1', sop: 'Do something' },
        { id: 'step2', sop: 'Do something else' }
      ]
    };
    
    expect(() => validateWorkflow(workflow)).not.toThrow();
  });

  test('throws for missing steps array', () => {
    const workflow = { id: 'test' };
    
    expect(() => validateWorkflow(workflow)).toThrow(WorkflowValidationError);
    expect(() => validateWorkflow(workflow)).toThrow('steps');
  });

  test('throws for empty steps array', () => {
    const workflow = { id: 'test', steps: [] };
    
    expect(() => validateWorkflow(workflow)).toThrow(WorkflowValidationError);
  });

  test('throws for step without id', () => {
    const workflow = {
      id: 'test',
      steps: [{ sop: 'No id here' }]
    };
    
    expect(() => validateWorkflow(workflow)).toThrow(WorkflowValidationError);
    expect(() => validateWorkflow(workflow)).toThrow('id');
  });

  test('throws for step defining sub_workflow (Contract violation)', () => {
    const workflow = {
      id: 'test',
      steps: [
        { id: 'step1', sop: 'Do something', sub_workflow: { steps: [] } }
      ]
    };
    
    expect(() => validateWorkflow(workflow)).toThrow(WorkflowValidationError);
    expect(() => validateWorkflow(workflow)).toThrow('sub-workflow');
  });

  test('throws for gate routing to non-brain target (Contract violation)', () => {
    const workflow = {
      id: 'test',
      steps: [
        {
          id: 'step1',
          sop: 'Do something',
          gates: [{ routes_to: 'worker' }]
        }
      ]
    };
    
    expect(() => validateWorkflow(workflow)).toThrow(WorkflowValidationError);
    expect(() => validateWorkflow(workflow)).toThrow('brain');
  });
});

describe('Contract Violation Detection (S1-01 Step 4)', () => {
  test('ContractViolationError class exists with correct properties', () => {
    const error = new ContractViolationError('Test violation');
    expect(error.code).toBe('CONTRACT_VIOLATION');
    expect(error.message).toBe('Test violation');
    expect(error.name).toBe('ContractViolationError');
  });
  
  test('All error classes have correct codes', () => {
    const errors = [
      { cls: WorkflowNotFoundError, code: 'WORKFLOW_NOT_FOUND' },
      { cls: WorkflowLoadError, code: 'WORKFLOW_LOAD_FAILED' },
      { cls: WorkflowParseError, code: 'WORKFLOW_PARSE_ERROR' },
      { cls: WorkflowValidationError, code: 'WORKFLOW_VALIDATION_ERROR' },
      { cls: ContractViolationError, code: 'CONTRACT_VIOLATION' },
      { cls: StepExecutionError, code: 'STEP_EXECUTION_FAILED' },
    ];
    
    errors.forEach(({ cls, code }) => {
      const err = new cls('test');
      expect(err.code).toBe(code);
    });
  });
});
