/**
 * useSessionOps Hook Tests
 */

import { renderHook, act } from '@testing-library/react';
import useSessionOps from './useSessionOps';
import { ideas as ideasApi, sessions as sessionsApi } from '../api.js';

jest.mock('../api.js', () => ({
  ideas: {
    create: jest.fn(),
  },
  sessions: {
    create: jest.fn(),
  },
}));

describe('useSessionOps', () => {
  const mockDeps = {
    ideas: [],
    setIdeas: jest.fn(),
    focusId: 'project-1',
    sessionSecs: 3600,
    sessionStart: { current: new Date(Date.now() - 3600000) }, // 1 hour ago
    sessionLog: 'Session notes',
    setSessionLog: jest.fn(),
    setSessionOn: jest.fn(),
    setSessionSecs: jest.fn(),
    setSessionStart: jest.fn(),
    setFocusId: jest.fn(),
    setCheckinLastDate: jest.fn(),
    setShowCheckinModal: jest.fn(),
    setShowTrainingModal: jest.fn(),
    setShowOutreachModal: jest.fn(),
    setTodayCheckin: jest.fn(),
    setTodayOutreach: jest.fn(),
    setWeeklyTraining: jest.fn(),
    setNewIdea: jest.fn(),
    projects: [],
    saveFile: jest.fn(),
    fmtTime: (s) => `${s}s`,
    showToast: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('addIdea', () => {
    it('should create new idea', async () => {
      ideasApi.create.mockResolvedValueOnce({ success: true, id: 'idea-123' });

      const { result } = renderHook(() => useSessionOps(mockDeps));

      await act(async () => {
        await result.current.addIdea('New Idea', ['tag1']);
      });

      expect(ideasApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'New Idea',
        })
      );
      expect(mockDeps.showToast).toHaveBeenCalledWith(
        expect.stringContaining('Idea banked')
      );
    });

    it('should handle API errors', async () => {
      ideasApi.create.mockRejectedValueOnce(new Error('API Error'));

      const { result } = renderHook(() => useSessionOps(mockDeps));

      await act(async () => {
        await result.current.addIdea('New Idea');
      });

      expect(mockDeps.showToast).toHaveBeenCalledWith(
        expect.stringContaining('failed')
      );
    });
  });

  describe('endSession', () => {
    it('should not create session if duration is 0', async () => {
      const depsWithNoDuration = {
        ...mockDeps,
        sessionSecs: 0,
        sessionStart: { current: new Date() }, // No time elapsed
      };

      const { result } = renderHook(() => useSessionOps(depsWithNoDuration));

      await act(async () => {
        await result.current.endSession();
      });

      expect(sessionsApi.create).not.toHaveBeenCalled();
    });

    it('should not create session if no focusId', async () => {
      const depsWithNoFocus = {
        ...mockDeps,
        focusId: null,
      };

      const { result } = renderHook(() => useSessionOps(depsWithNoFocus));

      await act(async () => {
        await result.current.endSession();
      });

      expect(sessionsApi.create).not.toHaveBeenCalled();
    });

    it('should create session with correct duration', async () => {
      sessionsApi.create.mockResolvedValueOnce({ success: true });

      const { result } = renderHook(() => useSessionOps(mockDeps));

      await act(async () => {
        await result.current.endSession();
      });

      expect(sessionsApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          project_id: 'project-1',
          duration_s: expect.any(Number),
          log: 'Session notes',
        })
      );

      expect(mockDeps.setSessionOn).toHaveBeenCalledWith(false);
    });
  });

  describe('saveCheckin', () => {
    it('should show toast on failure when fetch fails', async () => {
      global.fetch = jest
        .fn()
        .mockRejectedValueOnce(new Error('Network error'));

      const { result } = renderHook(() => useSessionOps(mockDeps));

      await act(async () => {
        await result.current.saveCheckin({ rating: 5 });
      });

      expect(mockDeps.showToast).toHaveBeenCalledWith(
        expect.stringContaining('Failed')
      );
    });
  });
});
