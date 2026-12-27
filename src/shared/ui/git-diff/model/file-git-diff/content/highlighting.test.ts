import { observable, runInAction } from '@xmob/core';
import { expect, it, vi } from 'vitest';
import { setDiffEngine } from '@/shared/lib/diff/engines/preference';
import { buildContextLines } from '@/shared/lib/diff/expand-diff-context';
import { parseUnifiedDiff } from '@/shared/lib/diff/parse-unified-diff';
import {
  SyntaxHighlighter,
  type SyntaxTheme,
} from '@/shared/lib/syntax-highlight/syntax-highlighter';
import { FileDiffHighlighting } from './highlighting';

vi.mock('@/shared/lib/diff/engines/preference', async () => {
  const { observable, runInAction } = await import('@xmob/core');
  const engine = observable.box('vscode');
  return {
    getDiffEngine: () => engine.get(),
    setDiffEngine: (value: string) => runInAction(() => engine.set(value)),
  };
});

vi.mock('@/shared/lib/syntax-highlight/diff-worker/queue', () => ({
  requestDiffDecoration: vi.fn(),
  removeDiffDecoration: vi.fn(),
}));

const nextSyntax = (model: FileDiffHighlighting) => {
  const task = model.nextTask();
  if (task?.request.type !== 'syntax') {
    throw new Error('Expected a syntax request');
  }
  return { request: task.request, receive: task.receive };
};

it('uses the latest visibility when an offscreen file enters the viewport', () => {
  let observed: IntersectionObserverCallback | undefined;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        observed = callback;
      }

      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  const parsed = parseUnifiedDiff('@@ -0,0 +1 @@\n+export const value = 1;');
  const line = parsed.hunks[0].lines[0];
  const model = new FileDiffHighlighting({
    parsed: () => parsed,
    paths: () => ['model.ts'],
    theme: () => 'dracula-official',
  });
  const ref = model.lineRef(line, null);
  try {
    model.attach({ parentElement: {} } as HTMLDivElement);
    ref({} as HTMLSpanElement);
    if (!observed) throw new Error('Expected a visibility observer');
    observed(
      [
        { isIntersecting: false },
        { isIntersecting: true },
      ] as IntersectionObserverEntry[],
      {} as IntersectionObserver,
    );
    expect(nextSyntax(model).request.lines).toEqual([line.text]);
  } finally {
    ref(null);
    model.attach(null);
    vi.unstubAllGlobals();
  }
});

it('replays a missing grammar without getting stuck on a failed syntax chunk', () => {
  const lines = Array.from(
    { length: 40 },
    (_, i) => `+export const value${i} = ${i};`,
  );
  const parsed = parseUnifiedDiff(['@@ -0,0 +1,40 @@', ...lines].join('\n'));
  const line = parsed.hunks[0].lines[39];
  const model = new FileDiffHighlighting({
    parsed: () => parsed,
    paths: () => ['model.ts'],
    theme: () => 'dracula-official',
  });
  const ref = model.lineRef(line, null);
  model.attach({ parentElement: {} } as HTMLDivElement);
  ref({} as HTMLSpanElement);
  try {
    nextSyntax(model).receive({ type: 'syntax', tokens: [] });
    const later = nextSyntax(model);
    expect(later.request.start).toBe(32);
    later.receive({ type: 'missing-state' });
    const replay = nextSyntax(model);
    expect(replay.request.start).toBe(0);
    replay.receive({ type: 'syntax', tokens: [] });
    nextSyntax(model).receive({ type: 'error' });
    expect(model.getTokens(line)).toBeNull();
    expect(model.nextTask()).toBeUndefined();
  } finally {
    ref(null);
    model.attach(null);
  }
});

it('highlights revealed context with grammar from the hidden file prefix', async () => {
  const theme = 'tokyo-night-light';
  const source = [
    ...Array.from({ length: 31 }, () => '// Hidden context'),
    'const queryScript = `',
    `  const query = \${JSON.stringify(parameter)};`,
    '`;',
    'const output = queryScript;',
  ];
  const parsed = parseUnifiedDiff(
    '@@ -35 +35 @@\n-const output = "before";\n+const output = queryScript;',
  );
  const [expanded] = buildContextLines(source, 33, 33);
  const [, added] = parsed.hunks[0].lines;
  const cached = observable.box<string[] | undefined>(undefined, {
    deep: false,
  });
  const model = new FileDiffHighlighting({
    parsed: () => parsed,
    paths: () => ['file.ts'],
    theme: () => theme,
    source: () => {
      const lines = cached.get();
      return lines ? { lines, side: 'new' } : undefined;
    },
  });
  const refs = [expanded, added].map((line) => model.lineRef(line, null));
  model.attach({ parentElement: {} } as HTMLDivElement);
  try {
    runInAction(() => cached.set(source));
    for (const ref of refs) ref({} as HTMLSpanElement);

    const highlighter = new SyntaxHighlighter();
    const first = nextSyntax(model);
    expect(first.request).toMatchObject({
      start: 0,
      lines: source.slice(0, 32),
      emit: false,
    });
    const prefix = await highlighter.tokenizeDiffChunk(
      first.request.lines,
      'typescript',
      theme,
    );
    first.receive({ type: 'syntax', tokens: [] });

    const second = nextSyntax(model);
    expect(second.request).toMatchObject({
      id: first.request.id,
      start: 32,
      lines: source.slice(32),
      emit: true,
    });
    const { tokens } = await highlighter.tokenizeDiffChunk(
      second.request.lines,
      'typescript',
      theme,
      prefix.grammarState,
    );
    second.receive({ type: 'syntax', tokens });

    const full = await highlighter.highlightCodeBlockTokens(
      source.join('\n'),
      'typescript',
      theme,
    );
    expect(model.getTokens(expanded)).toEqual(full[32]);
    expect(model.getTokens(added)).toEqual(full[34]);
    expect(model.nextTask()).toBeUndefined();
  } finally {
    for (const ref of refs) ref(null);
    model.attach(null);
  }
});

it('keeps old and new template strings separate when only the patch is available', () => {
  const parsed = parseUnifiedDiff(
    '@@ -1,3 +1,3 @@\n-const script = `before\n+const script = `after\n   body\n `;',
  );
  const [deleted, added, context] = parsed.hunks[0].lines;
  const model = new FileDiffHighlighting({
    parsed: () => parsed,
    paths: () => ['file.ts'],
    theme: () => 'tokyo-night-light',
  });
  const refs = [deleted, added, context].map((line) =>
    model.lineRef(line, null),
  );
  model.attach({ parentElement: {} } as HTMLDivElement);
  try {
    for (const ref of refs) ref({} as HTMLSpanElement);
    const before = nextSyntax(model);
    expect(before.request.lines).toEqual([deleted.text, context.text, '`;']);
    before.receive({
      type: 'syntax',
      tokens: before.request.lines.map((content) => [
        { content, color: 'old' },
      ]),
    });
    expect(model.getTokens(deleted)?.[0].color).toBe('old');
    expect(model.getTokens(context)).toBeUndefined();

    const after = nextSyntax(model);
    expect(after.request.id).not.toBe(before.request.id);
    expect(after.request.lines).toEqual([added.text, context.text, '`;']);
    after.receive({
      type: 'syntax',
      tokens: after.request.lines.map((content) => [{ content, color: 'new' }]),
    });
    expect(model.getTokens(context)?.[0].color).toBe('new');
    expect(model.nextTask()).toBeUndefined();
  } finally {
    for (const ref of refs) ref(null);
    model.attach(null);
  }
});

it.each(['old', 'new'] as const)(
  'colors shared split context with only the %s grammar',
  async (side) => {
    const theme = 'tokyo-night-light';
    const line = 'const value = 1;';
    const before = ['/*', line, '*/'];
    const after = ['// Start', line, '// End'];
    const parsed = parseUnifiedDiff(
      [
        '@@ -1,3 +1,3 @@',
        '-/*',
        '+// Start',
        ` ${line}`,
        '-*/',
        '+// End',
      ].join('\n'),
    );
    const sharedLine = parsed.hunks[0].lines[2];
    const model = new FileDiffHighlighting({
      parsed: () => parsed,
      paths: () => ['file.ts'],
      theme: () => theme,
      side,
    });
    const ref = model.lineRef(sharedLine, null);
    model.attach({ parentElement: {} } as HTMLDivElement);
    try {
      ref({} as HTMLSpanElement);
      const { request, receive } = nextSyntax(model);
      const expectedLines = side === 'old' ? before : after;
      expect(request.lines).toEqual(expectedLines);
      const highlighter = new SyntaxHighlighter();
      const { tokens } = await highlighter.tokenizeDiffChunk(
        request.lines,
        request.language,
        request.theme,
      );
      receive({ type: 'syntax', tokens });
      expect(model.getTokens(sharedLine)).toEqual(tokens[1]);
      expect(model.getTokens(sharedLine)?.length).toSatisfy((count: number) =>
        side === 'old' ? count === 1 : count > 1,
      );
    } finally {
      ref(null);
      model.attach(null);
    }
  },
);

it('highlights deletions using the old template state before the hunk', async () => {
  const theme = 'tokyo-night-light';
  const opening = 'const script = `';
  const deleted = `  const before = \${runtimeConfigApp};`;
  const added = `  const after = \${runtimeConfigApp};`;
  const source = ['// New header', opening, '  shared', added, '`;'];
  const oldSource = [opening, '  shared', deleted, '`;'];
  const parsed = parseUnifiedDiff(
    [
      '@@ -0,0 +1 @@',
      '+// New header',
      '@@ -2,3 +3,3 @@',
      '   shared',
      `-${deleted}`,
      `+${added}`,
      ' `;',
    ].join('\n'),
  );
  const [, removed, inserted] = parsed.hunks[1].lines;
  const cached = observable.box<typeof source | undefined>(undefined, {
    deep: false,
  });
  const model = new FileDiffHighlighting({
    parsed: () => parsed,
    paths: () => ['file.ts'],
    theme: () => theme,
    source: () => {
      const lines = cached.get();
      return lines ? { lines, side: 'new' } : undefined;
    },
  });
  const refs = [removed, inserted].map((line) => model.lineRef(line, null));
  model.attach({ parentElement: {} } as HTMLDivElement);
  try {
    for (const ref of refs) ref({} as HTMLSpanElement);
    expect(nextSyntax(model).request.lines).toEqual([
      '  shared',
      deleted,
      '`;',
    ]);
    runInAction(() => cached.set(source));
    const highlighter = new SyntaxHighlighter();
    for (const expectedLines of [oldSource, source]) {
      const { request, receive } = nextSyntax(model);
      expect(request.lines).toEqual(expectedLines);
      const { tokens } = await highlighter.tokenizeDiffChunk(
        request.lines,
        request.language,
        request.theme,
      );
      receive({ type: 'syntax', tokens });
    }
    const [oldTokens, newTokens] = await Promise.all(
      [oldSource, source].map((lines) =>
        highlighter.highlightCodeBlockTokens(
          lines.join('\n'),
          'typescript',
          theme,
        ),
      ),
    );
    expect(model.getTokens(removed)).toEqual(oldTokens[2]);
    expect(model.getTokens(inserted)).toEqual(newTokens[3]);
    expect(model.nextTask()).toBeUndefined();
  } finally {
    for (const ref of refs) ref(null);
    model.attach(null);
  }
});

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

it('redecorates already mounted lines after changing the diff engine or pair', () => {
  const parsed = parseUnifiedDiff(`@@ -1,2 +1 @@
-old pairing
-original
+replacement`);
  const [oldPair, newPair, added] = parsed.hunks[0].lines;
  const model = new FileDiffHighlighting({
    parsed: () => parsed,
    paths: () => ['file.ts'],
    theme: () => 'dracula-official',
  });
  const element = {} as HTMLElement;
  model.attach({ parentElement: {} } as HTMLDivElement);
  try {
    const previousRef = model.lineRef(added, oldPair);
    previousRef(element);
    const previous = model.nextTask();
    expect(previous?.request).toMatchObject({
      type: 'words',
      engine: 'vscode',
    });

    setDiffEngine('classic');
    const changedEngine = model.nextTask();
    expect(changedEngine?.request).toMatchObject({
      type: 'words',
      engine: 'classic',
    });
    const segments = [{ text: 'replacement', highlight: 'add' }] as const;
    previous?.receive({ type: 'words', words: [[...segments]] });
    expect(model.getWords(added, oldPair)).toBeNull();
    changedEngine?.receive({ type: 'words', words: [[...segments]] });
    expect(model.getWords(added, oldPair)).toEqual(segments);

    previousRef(null);
    model.lineRef(added, newPair)(element);
    expect(model.getWords(added, newPair)).toBeNull();
    expect(model.nextTask()?.request).toMatchObject({
      type: 'words',
      engine: 'classic',
      pairs: [{ oldText: 'original' }],
    });
  } finally {
    model.attach(null);
    setDiffEngine('vscode');
  }
});

it('batches hidden context and resumes from the nearest earlier checkpoint', () => {
  const source = Array.from({ length: 800 }, (_, i) => `const n = ${i};`);
  const parsed = parseUnifiedDiff(
    ['@@ -0,0 +1,800 @@', ...source.map((line) => `+${line}`)].join('\n'),
  );
  const model = new FileDiffHighlighting({
    parsed: () => parsed,
    paths: () => ['file.ts'],
    theme: () => 'dracula-official',
  });
  const mount = (index: number) => {
    const ref = model.lineRef(parsed.hunks[0].lines[index], null);
    ref({} as HTMLElement);
    return () => ref(null);
  };
  const consume = (from: number, to: number, emit: boolean) => {
    const task = nextSyntax(model);
    expect(task.request).toMatchObject({
      start: from,
      lines: source.slice(from, to),
      emit,
    });
    task.receive({ type: 'syntax', tokens: [] });
  };

  model.attach({ parentElement: {} } as HTMLDivElement);
  try {
    // The most recently mounted rows can precede the first request.
    const unmountFar = mount(701);
    const unmountNear = mount(295);
    consume(0, 256, false);
    consume(256, 288, false);
    consume(288, 320, true);
    unmountNear();
    consume(320, 576, false);
    consume(576, 672, false);
    consume(672, 704, true);
    unmountFar();
    const unmountBack = mount(365);
    consume(320, 352, false);
    consume(352, 384, true);
    unmountBack();
    const unmountNext = mount(714);
    consume(704, 736, true);
    unmountNext();
    expect(model.nextTask()).toBeUndefined();
  } finally {
    model.attach(null);
  }
});
