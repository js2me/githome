import { observable, runInAction } from 'mobx';
import { expect, it, vi } from 'vitest';
import { parseUnifiedDiff } from '@/shared/lib/diff/parse-unified-diff';
import type { SyntaxTheme } from '@/shared/lib/syntax-highlight/syntax-highlighter';
import { FileDiffHighlighting } from './highlighting';

vi.mock('@/shared/lib/syntax-highlight/diff-worker/queue', () => ({
  requestDiffDecoration: vi.fn(),
  removeDiffDecoration: vi.fn(),
}));

it('drops the old worker response when the theme changes', () => {
  const parsed = parseUnifiedDiff('@@ -0,0 +1 @@\n+const value = 1;');
  const theme = observable({ syntaxTheme: 'tokyo-night-light' as SyntaxTheme });
  const model = new FileDiffHighlighting({
    parsed: () => parsed,
    paths: () => ['file.ts'],
    theme: () => theme.syntaxTheme,
  });
  const line = parsed.hunks[0].lines[0];
  const ref = model.lineRef(line, null);
  model.attach({ parentElement: {} } as HTMLDivElement);
  ref({} as HTMLSpanElement);
  try {
    const first = model.nextTask();
    if (!first) throw new Error('Expected initial syntax request');
    runInAction(() => {
      theme.syntaxTheme = 'dracula-official';
    });
    first.receive({
      type: 'syntax',
      tokens: [[{ content: line.text, color: 'old' }]],
    });
    expect(model.getTokens(line)).toBeUndefined();
    const second = model.nextTask();
    if (!second) throw new Error('Expected syntax request for the new theme');
    second.receive({
      type: 'syntax',
      tokens: [[{ content: line.text, color: 'new' }]],
    });
    expect(model.getTokens(line)?.[0].color).toBe('new');
  } finally {
    ref(null);
    model.attach(null);
  }
});

it('drops a worker response after the preview is detached', () => {
  const parsed = parseUnifiedDiff('@@ -0,0 +1 @@\n+const value = 1;');
  const model = new FileDiffHighlighting({
    parsed: () => parsed,
    paths: () => ['file.ts'],
    theme: () => 'tokyo-night-light',
  });
  const line = parsed.hunks[0].lines[0];
  const ref = model.lineRef(line, null);
  model.attach({ parentElement: {} } as HTMLDivElement);
  ref({} as HTMLSpanElement);
  const pending = model.nextTask();
  if (!pending) throw new Error('Expected syntax request');

  ref(null);
  model.attach(null);
  pending.receive({
    type: 'syntax',
    tokens: [[{ content: line.text, color: 'old' }]],
  });
  expect(model.getTokens(line)).toBeUndefined();
  expect(model.nextTask()).toBeUndefined();
});
