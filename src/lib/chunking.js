// src/lib/chunking.js — Text chunking with line tracking, overlap, and digest

import crypto from 'crypto';

export function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

const CHUNK_CONFIG = {
  text: {
    max_chunk_size: 6000,
    overlap: 500,
    preserve_lines: true,
    min_chunk_size: 100,
    priority: 'semantic',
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

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const projectedLength = current.length + line.length + 1; // +1 for newline

    if (
      projectedLength > config.max_chunk_size &&
      current.length >= config.min_chunk_size
    ) {
      const chunkText = current.trimEnd();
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
      const overlapLines = Math.floor(config.overlap / 80);
      const rewindTo = Math.max(0, i - overlapLines);
      const overlapContent = lines.slice(rewindTo, i).join('\n') + '\n';
      current = overlapContent;
      lineStart = rewindTo;
      charStart = lines
        .slice(0, lineStart)
        .reduce((acc, l) => acc + l.length + 1, 0);
    }

    current += line + '\n';
  }

  // Final chunk
  const finalText = current.trimEnd();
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
 */
export function chunkChat(content) {
  return chunkText(content, CHUNK_CONFIG.chat);
}
