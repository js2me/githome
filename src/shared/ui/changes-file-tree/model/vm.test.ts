import type { Virtualizer } from '@tanstack/solid-virtual';
import { autorun, observable, runInAction } from '@xmob/core';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import { getDiffFileKey } from '@/shared/lib/diff/diff-search';
import type { ChangeFileCategory } from '@/shared/lib/file-tree/change-file-category';
import type { Globals } from '@/shared/model/globals';

const storageKey = 'githome:changes-file-tree:group-by-category';

const makeChange = (path: string): ReviewFileChange => ({
  old_path: path,
  new_path: path,
  diff: '',
  new_file: true,
  renamed_file: false,
  deleted_file: false,
});

afterEach(() => vi.unstubAllGlobals());

it('reveals newly active files without jumping back on background tree updates', async () => {
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (frame: number) =>
    frames.delete(frame),
  );
  const flushFrames = () => {
    const pending = [...frames.values()];
    frames.clear();
    for (const callback of pending) callback(0);
  };

  const { ChangesFileTreeVM } = await import('./vm');
  const first = 'src/main.ts';
  const second = 'src/nested/utils.ts';
  const activeFile = observable.box<string | null>(
    getDiffFileKey(first, first),
  );
  const payload = {
    changes: [makeChange(first), makeChange(second)],
    activeFile,
    onSelectFile: vi.fn(),
    onToggleCategory: vi.fn(),
  };
  const model = new ChangesFileTreeVM({} as Globals, {
    id: 'changes-tree-scroll',
    payload,
  });
  const scrollToIndex = vi.fn();
  const bind = model.getNavRef({ scrollToIndex } as unknown as Virtualizer<
    HTMLElement,
    HTMLDivElement
  >);
  model.mount();
  bind({} as HTMLElement);
  try {
    flushFrames();
    expect(scrollToIndex).toHaveBeenCalledOnce();
    scrollToIndex.mockClear();

    model.setPayload({ ...payload, discussions: [] });
    flushFrames();
    expect(scrollToIndex).not.toHaveBeenCalled();

    const index = model.activeIndex;
    model.setPayload({
      ...payload,
      changes: [makeChange('lib/a.ts'), ...payload.changes],
    });
    expect(model.activeIndex).not.toBe(index);
    flushFrames();
    expect(scrollToIndex).not.toHaveBeenCalled();

    const folder = model.rows.find(({ node }) => node.path === 'src/nested');
    if (!folder) throw new Error('Expected nested folder');
    expect(model.rows.find(({ node }) => node.path === second)?.guides).toEqual(
      [true, false],
    );
    model.toggleFolder(folder.key);
    runInAction(() => activeFile.set(getDiffFileKey(second, second)));
    const newActiveIndex = model.activeIndex;
    model.setPayload({
      ...payload,
      changes: [makeChange('lib/b.ts'), ...model.payload.changes],
    });
    expect(model.activeIndex).not.toBe(newActiveIndex);
    flushFrames();
    expect(model.collapsedPaths.has(folder.key)).toBe(false);
    expect(scrollToIndex).toHaveBeenCalledExactlyOnceWith(model.activeIndex, {
      align: 'auto',
    });

    scrollToIndex.mockClear();
    model.toggleFolder(folder.key);
    model.setPayload({
      ...payload,
      changes: [...model.payload.changes, makeChange('z.ts')],
    });
    flushFrames();
    expect(model.collapsedPaths.has(folder.key)).toBe(true);
    expect(scrollToIndex).not.toHaveBeenCalled();
  } finally {
    bind(null);
    model.unmount();
  }
});

it('persists grouping, filters real paths and keeps same-named folders independent', async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  const { ChangesFileTreeVM } = await import('./vm');
  const { toggleChangesTreeGrouping } = await import('./grouping-preference');
  const hiddenCategories = observable.set<ChangeFileCategory>();
  const activeFile = observable.box<string | null>(null);
  const model = new ChangesFileTreeVM({} as Globals, {
    id: 'changes-tree',
    payload: {
      changes: [makeChange('src/main.ts'), makeChange('src/main.test.ts')],
      discussions: [],
      activeFile,
      onSelectFile: vi.fn(),
      hiddenCategories,
      onToggleCategory: vi.fn(),
    },
  });
  model.mount();

  try {
    expect(model.grouped).toBe(false);
    expect(model.tree).toHaveLength(1);

    toggleChangesTreeGrouping();
    expect(storage.get(storageKey)).toBe('true');

    const [implementationFolder, testsFolder] = model.rows.filter(
      ({ node }) => node.type === 'folder' && node.path === 'src',
    );
    expect(implementationFolder.key).not.toBe(testsFolder.key);
    model.toggleFolder(testsFolder.key);
    expect(model.rows.map(({ node }) => node.name)).toContain('main.ts');
    expect(model.rows.map(({ node }) => node.name)).not.toContain(
      'main.test.ts',
    );

    const [, tests] = model.tree;
    if (tests.type !== 'folder' || tests.children[0].type !== 'folder')
      throw new Error('Expected tests group and folder');
    const [testFile] = tests.children[0].children;
    if (testFile.type !== 'file') throw new Error('Expected test file');
    runInAction(() => activeFile.set(testFile.id));
    expect(model.rows[model.activeIndex].key).toBe(testFile.id);

    model.search('*.test.ts');
    expect(model.rows.map(({ node }) => node.name)).toEqual([
      'tests',
      'src',
      'main.test.ts',
    ]);

    expect(model.rows[model.activeIndex].guides).toEqual([false, false]);
    runInAction(() => hiddenCategories.add('tests'));
    expect(model.rows.map(({ node }) => node.name)).toEqual(['tests']);
    expect(model.activeIndex).toBe(-1);
    runInAction(() => hiddenCategories.delete('tests'));
    expect(model.rows[model.activeIndex].key).toBe(testFile.id);

    vi.resetModules();
    const { changesTreeGrouping } = await import('./grouping-preference');
    expect(changesTreeGrouping.get()).toBe(true);

    toggleChangesTreeGrouping();
    expect(storage.get(storageKey)).toBe('false');
  } finally {
    model.unmount();
  }
});

it('keeps virtual rows stable for equivalent searches and refreshes replaced files', async () => {
  const { ChangesFileTreeVM } = await import('./vm');
  const payload = {
    changes: [makeChange('src/Main.ts'), makeChange('lib/test.js')],
    activeFile: observable.box<string | null>(null),
    onSelectFile: vi.fn(),
    onToggleCategory: vi.fn(),
  };
  const model = new ChangesFileTreeVM({} as Globals, {
    id: 'filtered-tree',
    payload,
  });
  const render = vi.fn();
  const stop = autorun(() => render(model.rows));
  try {
    model.search('ma');
    const rows = model.rows;
    expect(rows.filter((row) => row.node.type === 'file')).toHaveLength(1);
    render.mockClear();
    model.search('MAIN');
    model.search('*.ts');
    expect(model.rows).toBe(rows);
    expect(render).not.toHaveBeenCalled();
    model.setPayload({ ...payload, changes: [makeChange('new.ts')] });
    expect(model.rows.some((row) => row.node.path === 'new.ts')).toBe(true);
    model.search('*.js');
    expect(model.rows).toHaveLength(0);
  } finally {
    stop();
  }
});
