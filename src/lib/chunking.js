// src/lib/chunking.js — Text chunking with line tracking, overlap, and digest

import crypto from 'crypto';

export function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

const CHUNK_CONFIG = {
  text: {
    max_chunk_size: 2000,
    overlap: 300,
    preserve_lines: true,
    min_chunk_size: 100,
    priority: 'semantic', // prefer paragraph/header boundaries
  },
  chat: {
    max_chunk_size: 3000,
    overlap: 200,
    group_by_message: true,
    speaker_aware: true,
  },
};

/**
 * Split text into overlapping chunks while tracking original line numbers.
 * @param {string} content — full raw text
 * @param {object} config — chunking parameters (uses CHUNK_CONFIG.text by default)
 * @returns {Array<{text, line_start, line_end, char_start, char_end, digest}>}
 */
export function chunkText(content, config = CHUNK_CONFIG.text) {
  const lines = content.split('\n');
  const chunks = [];
  let current = '';
  let lineStart = 0;
  let charStart = 0;

  // Helper: is this line a semantic boundary?
  const isBoundary = (line) => {
    // Header (markdown #)
    if (/^#{1,6}\s/.test(line)) return true;
    // Empty line
    if (/^\s*$/.test(line)) return true;
    // Reference link (e.g., [ref]:...)
    if (/^\[.*\]:/.test(line)) return true;
    return false;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check if adding this line exceeds max (and we have enough to make a chunk)
    const projectedLength = current.length + line.length + 1; // +1 for newline
    if (
      projectedLength > config.max_chunk_size &&
      current.length > config.min_chunk_size
    ) {
      // Emit current chunk
      const chunkText = current.trim();
      if (chunkText) {
        chunks.push({
          text: chunkText,
          line_start: lineStart,
          line_end: i - 1,
          char_start: charStart,
          char_end: charStart + current.length,
          digest: sha256(chunkText),
        });
      }

      // Overlap: rewind to include previous N lines
      const overlapLines = Math.floor(config.overlap / 80); // approx 80 chars/line
      const rewindTo = Math.max(0, i - overlapLines);
      const overlapLinesContent = lines.slice(rewindTo, i);
      current = overlapLinesContent.join('\n') + '\n';
      lineStart = rewindTo;
      charStart = lines.slice(0, lineStart).join('\n').length;
    }

    current += line + '\n';
  }

  // Final chunk
  const finalText = current.trim();
  if (finalText) {
    chunks.push({
      text: finalText,
      line_start: lineStart,
      line_end: lines.length - 1,
      char_start: charStart,
      char_end: charStart + current.length,
      digest: sha256(finalText),
    });
  }

  return chunks;
}

/**
 * Chunk chat/conversation text, grouping by message if configured.
 * For chat mode, the same algorithm is used but with different config.
 * (Future: could respect `group_by_message` to keep each message intact)
 */
export function chunkChat(content) {
  // Currently uses same chunkText with chat config.
  return chunkText(content, CHUNK_CONFIG.chat);
}
