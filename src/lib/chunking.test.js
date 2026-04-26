/**
 * Unit tests for src/lib/chunking.js
 * S2-01 — Chunking with line tracking
 */

import { chunkText, chunkChat, sha256 } from './chunking.js';

describe('Chunking Library', () => {
  describe('sha256', () => {
    it('should produce consistent hash', () => {
      const hash = sha256('hello');
      expect(hash).toBe(
        '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'
      );
    });
  });

  describe('chunkText', () => {
    it('should split long text into multiple chunks', () => {
      // Create text with many lines (each 50 chars) to ensure chunking
      const lines = Array.from({ length: 100 }, () => 'x'.repeat(50));
      const longText = lines.join('\n');
      const chunks = chunkText(longText);
      expect(chunks.length).toBeGreaterThan(1);
    });

    it('should track line_start and line_end correctly', () => {
      const text = 'line1\nline2\nline3\nline4\nline5';
      const chunks = chunkText(text, {
        max_chunk_size: 20,
        min_chunk_size: 5,
        overlap: 0,
      });
      chunks.forEach((c) => {
        expect(c.line_start).toBeLessThanOrEqual(c.line_end);
        expect(c.line_start).toBeGreaterThanOrEqual(0);
        expect(c.line_end).toBeLessThan(5);
      });
      // The full text has 5 lines (0-4). Ensure coverage.
      const allLines = new Set();
      chunks.forEach((c) => {
        for (let l = c.line_start; l <= c.line_end; l++) allLines.add(l);
      });
      expect(allLines.size).toBe(5);
    });

    it('should handle empty string', () => {
      const chunks = chunkText('');
      expect(chunks).toHaveLength(0);
    });

    it('should handle single line', () => {
      const chunks = chunkText('single line');
      expect(chunks).toHaveLength(1);
      expect(chunks[0].line_start).toBe(0);
      expect(chunks[0].line_end).toBe(0);
    });

    it('should handle text exactly at max_chunk_size', () => {
      const text = 'a'.repeat(2000);
      const chunks = chunkText(text);
      expect(chunks).toHaveLength(1);
    });

    it('should compute digest for each chunk', () => {
      const text = 'chunk1\nchunk2\nchunk3';
      const chunks = chunkText(text, {
        max_chunk_size: 10,
        min_chunk_size: 5,
        overlap: 0,
      });
      chunks.forEach((c) => {
        expect(c.digest).toMatch(/^[a-f0-9]{64}$/);
      });
    });

    it('should include char_start and char_end', () => {
      const text = 'abc\ndef\nghi';
      const chunks = chunkText(text, {
        max_chunk_size: 5,
        min_chunk_size: 2,
        overlap: 0,
      });
      expect(chunks[0].char_start).toBe(0);
      expect(chunks[0].char_end).toBeGreaterThan(chunks[0].char_start);
    });
  });

  describe('chunkChat', () => {
    it('should use chat config', () => {
      const chat = 'User: hello\nBot: hi\nUser: how are you';
      const chunks = chunkChat(chat);
      expect(Array.isArray(chunks)).toBe(true);
      expect(chunks).toHaveLength(1);
    });
  });
});
