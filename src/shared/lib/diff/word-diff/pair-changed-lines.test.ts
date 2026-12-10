import { expect, it } from 'vitest';
import { parseUnifiedDiff } from '../parse-unified-diff';
import { buildWordDiffPairMap } from './pair-changed-lines';

const linesFromPatch = (patch: string) =>
  parseUnifiedDiff(patch).hunks[0].lines;

it('matches across a missing-newline marker', () => {
  const lines = linesFromPatch(`@@ -1 +1 @@
-const before = runTask();
\\ No newline at end of file
+const after = runTask();`);

  const pairs = buildWordDiffPairMap(lines);
  expect(pairs.size).toBe(2);
  expect(pairs.get(lines[0])).toBe(lines[2]);
  expect(pairs.get(lines[2])).toBe(lines[0]);
});

it('does not pair across shared context lines', () => {
  const lines = linesFromPatch(`@@ -1,2 +1,2 @@
-const retries = 1;
 unchanged();
+const retries = 2;`);
  expect(buildWordDiffPairMap(lines).size).toBe(0);
});

it('prefers the best candidate without pairing two lines to it', () => {
  const lines = linesFromPatch(`@@ -1,2 +1 @@
-const next = this.calculatePosition(previous);
-const current = this.calculatePosition(previous);
+const current = this.calculatePosition(target);`);

  const pairs = buildWordDiffPairMap(lines);
  expect(pairs.size).toBe(2);
  expect(pairs.get(lines[1])).toBe(lines[2]);
});

it('leaves large rewrites as line-only changes', () => {
  const size = 65;
  const lines = linesFromPatch(
    [
      `@@ -1,${size} +1,${size} @@`,
      ...Array.from({ length: size }, (_, i) => `-const setting${i} = false;`),
      ...Array.from({ length: size }, (_, i) => `+const setting${i} = true;`),
    ].join('\n'),
  );
  expect(buildWordDiffPairMap(lines).size).toBe(0);
});

it('aligns the constructor with its previous signature in VS Code mode', () => {
  const lines = linesFromPatch(`@@ -53,4 +67 @@
-  private readonly options: ModalStoreOptions;
-
-  constructor(options: ModalStoreOptions = {}) {
-    this.options = options;
+  constructor(private readonly options: ModalStoreOptions = {}) {`);

  const pairs = buildWordDiffPairMap(lines);
  expect(pairs.get(lines[4])).toBe(lines[2]);
  expect(pairs.has(lines[0])).toBe(false);
  expect(
    buildWordDiffPairMap(lines, 'syntax', 'modal-store.ts').get(lines[4]),
  ).toBe(lines[2]);
  expect(buildWordDiffPairMap(lines, 'classic').get(lines[4])).toBe(lines[0]);
});

it('uses syntax to distinguish different statements with the same arguments', () => {
  const lines = linesFromPatch(`@@ -1 +1 @@
-  return validate(currentValue, options);
+  throw validate(currentValue, options);`);

  expect(buildWordDiffPairMap(lines, 'syntax', 'index.ts').size).toBe(0);
  expect(buildWordDiffPairMap(lines, 'syntax', 'example.txt')).toEqual(
    buildWordDiffPairMap(lines, 'vscode'),
  );
  expect(buildWordDiffPairMap(lines, 'vscode').get(lines[1])).toBe(lines[0]);
});

it.each([
  [
    'handler.py',
    '    return validate(value, options)',
    '    raise validate(value, options)',
  ],
  [
    'handler.go',
    '    return validate(value, options)',
    '    defer validate(value, options)',
  ],
])(
  'distinguishes different statements with the same arguments in %s',
  (path, before, after) => {
    const lines = linesFromPatch(`@@ -1 +1 @@\n-${before}\n+${after}`);

    expect(buildWordDiffPairMap(lines, 'vscode', path).get(lines[1])).toBe(
      lines[0],
    );
    expect(buildWordDiffPairMap(lines, 'syntax', path).size).toBe(0);
  },
);

it.each([
  [
    'handler.py',
    '    async def handle(self, request):',
    '    async def handle(self, request, attempt):',
  ],
  [
    'handler.go',
    'func (h *Handler) Handle(value Request) error {',
    'func (h *Handler) Handle(value Request, attempt int) error {',
  ],
])(
  'aligns a changed declaration in %s without its body',
  (path, before, after) => {
    const lines = linesFromPatch(`@@ -1 +1 @@\n-${before}\n+${after}`);
    expect(buildWordDiffPairMap(lines, 'syntax', path).get(lines[1])).toBe(
      lines[0],
    );
  },
);

it.each(['handler.py', 'handler.go'])(
  'falls back to text alignment for incomplete expressions in %s',
  (path) => {
    const lines = linesFromPatch(`@@ -1 +1 @@
-    validate(current_value,
+    validate(previous_value,`);
    const pairs = buildWordDiffPairMap(lines, 'syntax', path);
    expect(pairs).toEqual(buildWordDiffPairMap(lines, 'vscode', path));
    expect(pairs.get(lines[1])).toBe(lines[0]);
  },
);

it.each([
  ['view.html', '<widget>', '</widget>'],
  ['view.css', 'color: orange;', '.color orange {'],
  ['view.svg', '<linearGradient>', '</linearGradient>'],
  ['config.json', '"feature": "dark",', '"feature dark",'],
  ['config.yml', 'feature: dark', '- feature dark'],
])('does not pair different structural roles in %s', (path, before, after) => {
  const lines = linesFromPatch(`@@ -1 +1 @@\n-${before}\n+${after}`);
  expect(buildWordDiffPairMap(lines, 'vscode', path).get(lines[1])).toBe(
    lines[0],
  );
  expect(buildWordDiffPairMap(lines, 'syntax', path).size).toBe(0);
});

it('falls back to text alignment for blocks over the syntax budget', () => {
  const name = 'widget'.repeat(60);
  const lines = linesFromPatch(
    [
      '@@ -1,24 +1,24 @@',
      ...Array.from({ length: 24 }, () => `-<${name}>`),
      ...Array.from({ length: 24 }, () => `+</${name}>`),
    ].join('\n'),
  );

  const syntax = buildWordDiffPairMap(lines, 'syntax', 'view.html');
  expect(syntax).toEqual(buildWordDiffPairMap(lines, 'vscode', 'view.html'));
  expect(syntax.size).toBe(48);
});
