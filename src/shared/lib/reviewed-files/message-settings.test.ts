import { marked } from 'marked';
import { describe, expect, it } from 'vitest';
import {
  formatReviewMessage,
  getReviewMessage,
  isReviewMessageEmoji,
} from './message-settings';
import { formatReviewedFiles, readReviewNote } from './note';

describe('review message settings', () => {
  it('defaults to eyes with no additional text', () => {
    expect(getReviewMessage()).toBe('👀');
  });

  it('accepts one emoji, including joined emoji and flags', () => {
    expect(isReviewMessageEmoji('🧑‍💻')).toBe(true);
    expect(isReviewMessageEmoji('🇫🇷')).toBe(true);
    expect(isReviewMessageEmoji('1️⃣')).toBe(true);
    expect(isReviewMessageEmoji('👀✅')).toBe(false);
    expect(isReviewMessageEmoji('abc')).toBe(false);
  });

  it('writes the optional text literally and keeps the marker hidden', () => {
    const message = formatReviewMessage('✅', 'Готово! **текст** <!-- -->');
    const body = formatReviewedFiles([], undefined, message);
    const note = readReviewNote(body);
    expect(note?.files).toEqual([]);
    expect(marked.parseInline(note?.message ?? '')).toBe(
      '✅ Готово! **текст** &lt;!-- --&gt;',
    );
  });
});
