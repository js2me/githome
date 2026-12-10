import { expect, it } from 'vitest';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import { buildDiffVirtualRows } from '@/shared/lib/diff/build-diff-virtual-rows';
import {
  getChangePatchStats,
  parseUnifiedDiff,
} from '@/shared/lib/diff/parse-unified-diff';
import { indexDiffRows } from './rows';

const change: ReviewFileChange = {
  old_path: 'file.ts',
  new_path: 'file.ts',
  diff: '@@ -1 +1 @@\n-const currentVersion = before();\n+const currentVersion = after();',
  new_file: false,
  deleted_file: false,
  renamed_file: false,
};

const buildPatchLines = (diff: string) =>
  buildDiffVirtualRows({
    change: { ...change, diff },
    parsed: parseUnifiedDiff(diff),
    threadIndex: new Map(),
  }).filter((row) => row.type === 'line');

it('places the form after its line threads without adding it to the virtual row order', () => {
  const inline = {
    discussionId: 'inline',
    notes: [],
    resolved: false,
    resolvable: true,
  };
  const orphan = { ...inline, discussionId: 'orphan' };
  const rows = buildDiffVirtualRows({
    change,
    parsed: parseUnifiedDiff(change.diff),
    threadIndex: new Map([
      ['file.ts:new:1', [inline]],
      ['file.ts:new:9', [orphan]],
    ]),
  });
  const { byId, formAfter } = indexDiffRows(rows);
  expect(rows.map(({ type }) => type)).toEqual([
    'hunk',
    'line',
    'line',
    'thread',
    'thread',
  ]);
  expect(formAfter.get('file.ts:new:1')).toBe(byId.get('thread:inline'));
  expect(formAfter.get('file.ts:new:1')).not.toBe(byId.get('thread:orphan'));
  const first = rows[1];
  if (first.type !== 'line') throw new Error('Expected a deleted line');
  expect(first.pairedLine?.text).toBe('const currentVersion = after();');
  expect(first).not.toHaveProperty('wordDiffSegments');
});

it('pairs modified calls with their replacements after inserted lines', () => {
  const rows = buildPatchLines(`@@ -138,2 +150,4 @@
-    const modal = new ModalBase(this, params);
-    this.attach(modal.id, modal as Modal<AnyObject, any>);
+    // Обычное окно принадлежит области, в которой его создали.
+    const signal = this.getScopeSignal();
+    const modal = new ModalBase(this, params, () => signal);
+    this.attach(modal.id, modal, signal);`);
  expect(rows.map(({ prefix }) => prefix)).toEqual([
    '-',
    '-',
    '+',
    '+',
    '+',
    '+',
  ]);

  const [oldModal, oldAttach, comment, signal, newModal, newAttach] = rows;
  expect(oldModal.pairedLine).toBe(newModal.line);
  expect(newModal.pairedLine).toBe(oldModal.line);
  expect(oldAttach.pairedLine).toBe(newAttach.line);
  expect(newAttach.pairedLine).toBe(oldAttach.line);
  expect(comment.pairedLine).toBeNull();
  expect(signal.pairedLine).toBeNull();
});

it('keeps unrelated statements unpaired even when they share an identifier', () => {
  const rows = buildPatchLines(`@@ -17 +20 @@
-    return mfHostRuntime.ensureMfRenderGate(platform, gate);
+    if (platform.scope?.signal.aborted)`);
  expect(rows.map(({ pairedLine }) => pairedLine)).toEqual([null, null]);
});

it('preserves pairing for a property rename in an action map', () => {
  const [previous, next] = buildPatchLines(`@@ -76 +76 @@
-      connectMfHostRemote: action,
+      connect: action,`);
  expect(previous.pairedLine).toBe(next.line);
  expect(next.pairedLine).toBe(previous.line);
});

it('reuses raw patch stats while invalidating a changed patch under the same key', () => {
  const file = { ...change };
  const stats = getChangePatchStats(file);
  expect(getChangePatchStats(file)).toBe(stats);
  file.diff = '@@ -0,0 +1,2 @@\n+first\n+second';
  expect(getChangePatchStats(file)).toMatchObject({
    additions: 2,
    deletions: 0,
  });
});
