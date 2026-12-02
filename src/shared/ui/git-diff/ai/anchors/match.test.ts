import { describe, expect, it } from 'vitest';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { AiAnchor } from '../model/context';
import { checkAiAnchorInFile, locateAiThread } from './index';

const update = (
  diff: string,
  overrides?: Partial<ReviewFileChange>,
): ReviewFileChange => ({
  old_path: 'src/client.ts',
  new_path: 'src/client.ts',
  diff,
  new_file: false,
  renamed_file: false,
  deleted_file: false,
  ...overrides,
});

const anchor = {
  start: '+7',
  end: '+8',
  startKey: 'src/client.ts:new:7',
  endKey: 'src/client.ts:new:8',
  snippet: '+7 +const next = new Client();\n+8 +next.load();',
} satisfies AiAnchor;

const snapshot = {
  oldPath: 'src/client.ts',
  newPath: 'src/client.ts',
  anchor,
};

describe('AI discussion anchors across review revisions', () => {
  it('keeps the original anchor in the same revision even before context is loaded', () => {
    const change = update('');
    expect(locateAiThread(snapshot, [change], true)).toEqual({
      change,
      anchor,
      relocated: false,
    });
    expect(
      locateAiThread(
        snapshot,
        [update('', { old_path: 'src/other.ts' })],
        true,
      ),
    ).toBeUndefined();
  });

  it('relocates an exact signed range in the same file', () => {
    const change = update(
      '@@ -13,1 +13,3 @@\n export function create() {\n+const next = new Client();\n+next.load();',
    );
    expect(locateAiThread(snapshot, [change], false)).toEqual({
      change,
      anchor: {
        start: '+14',
        end: '+15',
        startKey: 'src/client.ts:new:14',
        endKey: 'src/client.ts:new:15',
        snippet: '+14 +const next = new Client();\n+15 +next.load();',
      },
      relocated: true,
    });
  });

  it('uses the tracked file rename and new line key', () => {
    const change = update(
      '@@ -6,1 +6,3 @@\n export function create() {\n+const next = new Client();\n+next.load();',
      { new_path: 'src/request.ts', renamed_file: true },
    );
    expect(locateAiThread(snapshot, [change], false)).toMatchObject({
      change,
      anchor: {
        startKey: 'src/request.ts:new:7',
        endKey: 'src/request.ts:new:8',
      },
      relocated: true,
    });
    expect(
      locateAiThread(
        snapshot,
        [{ ...change, old_path: 'other.ts', renamed_file: false }],
        false,
      ),
    ).toBeUndefined();
  });

  it('preserves old-side deleted-line keys rather than reusing new line numbers', () => {
    const removed = {
      ...anchor,
      start: '−7',
      end: '−7',
      startKey: 'src/client.ts:old:7',
      endKey: 'src/client.ts:old:7',
      snippet: '−7 -const next = getCachedClient();',
    };
    const change = update(
      '@@ -10,2 +10,1 @@\n existing();\n-const next = getCachedClient();',
    );
    expect(
      locateAiThread({ ...snapshot, anchor: removed }, [change], false),
    ).toMatchObject({
      anchor: {
        start: '−11',
        end: '−11',
        startKey: 'src/client.ts:old:11',
        endKey: 'src/client.ts:old:11',
      },
      relocated: true,
    });
  });

  it('does not attach a range when text or diff side changed', () => {
    expect(
      locateAiThread(
        snapshot,
        [
          update(
            '@@ -6,1 +6,3 @@\n create();\n+const next = client();\n+next.load();',
          ),
        ],
        false,
      ),
    ).toBeUndefined();
    expect(
      locateAiThread(
        snapshot,
        [update('@@ -7,2 +7,2 @@\n const next = new Client();\n next.load();')],
        false,
      ),
    ).toBeUndefined();
  });

  it('does not attach duplicated, truncated or unrelated snippets', () => {
    const patch = '@@ -1,0 +1,2 @@\n+const next = new Client();\n+next.load();';
    expect(
      locateAiThread(
        snapshot,
        [
          update(
            `${patch}\n@@ -12,0 +12,2 @@\n+const next = new Client();\n+next.load();`,
          ),
        ],
        false,
      ),
    ).toBeUndefined();
    expect(
      locateAiThread(snapshot, [update(patch, { too_large: true })], false),
    ).toBeUndefined();
    expect(
      locateAiThread(
        snapshot,
        [
          update(patch),
          update(patch, { renamed_file: true, new_path: 'src/renamed.ts' }),
        ],
        false,
      ),
    ).toBeUndefined();
  });

  it('does not join code blocks separated by undisplayed source lines', () => {
    const change = update(
      '@@ -1,0 +1,1 @@\n+const next = new Client();\n@@ -12,0 +12,1 @@\n+next.load();',
    );
    expect(locateAiThread(snapshot, [change], false)).toBeUndefined();
  });

  it('finds file-level discussions on unchanged paths and explicit renames', () => {
    const file = { ...snapshot, anchor: undefined };
    const change = update('');
    const moved = update('', {
      new_path: 'src/request.ts',
      renamed_file: true,
    });
    expect(locateAiThread(file, [change], false)).toEqual({
      change,
      relocated: false,
    });
    expect(locateAiThread(file, [moved], false)).toEqual({
      change: moved,
      relocated: true,
    });
    expect(locateAiThread(file, [change, moved], false)).toBeUndefined();
    expect(
      locateAiThread(file, [{ ...change, deleted_file: true }], false),
    ).toBeUndefined();
  });
});

describe('matching exact new-side text in the current file', () => {
  it('finds a unique occurrence beyond the diff, including CRLF files', () => {
    expect(
      checkAiAnchorInFile(
        anchor,
        'before();\r\nconst next = new Client();\r\nnext.load();\r\nafter();',
      ),
    ).toBe('present');
  });

  it('rejects missing, changed or interrupted source ranges', () => {
    expect(checkAiAnchorInFile(anchor, '')).toBe('absent');
    expect(
      checkAiAnchorInFile(
        anchor,
        'const next = new Client();\ninterruption;\nnext.load();',
      ),
    ).toBe('absent');
  });

  it('does not assume absence when content or a usable newer-side anchor is unavailable', () => {
    expect(checkAiAnchorInFile(anchor, undefined)).toBe('unknown');
    expect(checkAiAnchorInFile(undefined, 'a real file')).toBe('unknown');
    expect(
      checkAiAnchorInFile(
        { ...anchor, snippet: '−7 -const next = new Client();' },
        'unrelated file',
      ),
    ).toBe('unknown');
    expect(
      checkAiAnchorInFile(
        { ...anchor, snippet: '+1 +}' },
        'function find() {\n}',
      ),
    ).toBe('unknown');
    expect(
      checkAiAnchorInFile(
        anchor,
        'const next = new Client();\nnext.load();\nconst next = new Client();\nnext.load();',
      ),
    ).toBe('unknown');
  });
});
