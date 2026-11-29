import { expect, it } from 'vitest';
import { SyntaxHighlighter } from '../syntax-highlighter';

it('keeps multi-line grammar state across worker chunk boundaries', async () => {
  const highlighter = new SyntaxHighlighter();
  const lines = [
    'const html = `<div>',
    '  content',
    '</div>`;',
    'export const next = 2;',
  ];
  const full = await highlighter.tokenizeDiffChunk(
    lines,
    'typescript',
    'tokyo-night-light',
  );
  const first = await highlighter.tokenizeDiffChunk(
    lines.slice(0, 1),
    'typescript',
    'tokyo-night-light',
  );
  expect(first.grammarState).toBeDefined();
  const last = await highlighter.tokenizeDiffChunk(
    lines.slice(1),
    'typescript',
    'tokyo-night-light',
    first.grammarState,
  );
  expect([...first.tokens, ...last.tokens]).toEqual(full.tokens);
});
