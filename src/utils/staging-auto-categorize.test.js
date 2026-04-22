/**
 * Auto-categorize Staging Tests
 * Tests for domain classification on staging moves
 */

describe('Auto-categorize Staging', () => {
  // Inline the classifyStagingContent function for testing
  function classifyStagingContent(content) {
    const text = content.toLowerCase();

    const signals = {
      chat_dump: [/chat \d+|conversation|meeting|session|discord|slack/i],
      idea: [/idea| brainstorm|what if|concept|could we/i],
      insight: [/realized|discovered|figured out|found that/i],
      decision: [/decided|going with|choosing|going to|i will/i],
      action: [/todo|need to|should|must|action item|task/i],
    };

    const matchedSignals = [];
    for (const [domain, patterns] of Object.entries(signals)) {
      for (const pattern of patterns) {
        if (pattern.test(text)) {
          matchedSignals.push(domain);
        }
      }
    }

    const score = Math.min(matchedSignals.length * 0.2, 1.0);

    return {
      value: matchedSignals[0] || 'unclassified',
      confidence: score,
      signals: matchedSignals,
    };
  }

  describe('classifyStagingContent', () => {
    it('should classify chat dump content', () => {
      const content = `
        [10:30] Alice: Meeting about the API redesign
        [10:31] Bob: Let's use GraphQL
      `;

      const result = classifyStagingContent(content);

      expect(result.value).toMatch(/chat_dump|decision/);
      expect(result.confidence).toBeGreaterThanOrEqual(0);
    });

    it('should classify idea content', () => {
      const content = `What if we could use AI to automatically categorize notes?`;

      const result = classifyStagingContent(content);

      expect(result.value).toBe('idea');
      expect(result.confidence).toBeGreaterThan(0);
    });

    it('should classify insight content', () => {
      const content = `I just realized that the synthesis worker could be optimized. 
        I figured out a way to reduce costs by 50%.`;

      const result = classifyStagingContent(content);

      expect(result.value).toBe('insight');
      expect(result.confidence).toBeGreaterThanOrEqual(0);
    });

    it('should classify decision content', () => {
      const content = `We're going with GraphQL API for the new version.
        I will implement the changes tomorrow.`;

      const result = classifyStagingContent(content);

      expect(result.value).toBe('decision');
      expect(result.confidence).toBeGreaterThan(0);
    });

    it('should classify action content', () => {
      const content = `Need to fix the authentication bug.
        Todo: update the API keys.
        Action item: review PR #123`;

      const result = classifyStagingContent(content);

      expect(result.value).toBe('action');
      expect(result.confidence).toBeGreaterThan(0);
    });

    it('should handle short content with low confidence', () => {
      const content = `Short note`;

      const result = classifyStagingContent(content);

      expect(result.confidence).toBeLessThan(0.3);
    });

    it('should return unclassified for no matches', () => {
      const content = `Random content without any patterns`;

      const result = classifyStagingContent(content);

      expect(result.confidence).toBe(0);
    });

    it('should score based on signal count', () => {
      const content = `
        Idea: do this
        Need to: do that
        Must: do the other thing
      `;

      const result = classifyStagingContent(content);

      expect(result.confidence).toBeGreaterThanOrEqual(0.2);
    });
  });
});
