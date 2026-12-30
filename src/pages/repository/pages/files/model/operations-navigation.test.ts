import { runInAction } from '@xmob/core';
import { createMemoryHistory, createQueryParams } from 'mobx-location-history';
import { describe, expect, it, vi } from 'vitest';
import { FileTabQueues } from '@/features/workspace-navigation/model/tabs/file-tab-queues';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { displayGitPath } from '@/shared/lib/repository-files/path/display';
import { FilesPageQuerySync } from './files-page-query-sync';
import { RepositoryOperations } from './remote/operations';
import type { FilesPageVM } from './vm';

function editor() {
  const history = createMemoryHistory({
    initialEntries: ['/before', '/files', '/after'],
    initialIndex: 1,
  });
  const unmount = new AbortController();
  const operations = new RepositoryOperations({
    connection: {},
    globals: {
      history,
      navigation: { files: { queues: new FileTabQueues() } },
      stores: { navTree: { items: [] }, settings: { connections: [] } },
    },
    unmountSignal: unmount.signal,
  } as unknown as FilesPageVM);
  operations.open('create');
  return { history, operations, unmount };
}

describe('Remote file editor navigation', () => {
  it('distinguishes sibling names and preserves exact paths on Back and Forward', () => {
    const paths = [
      'sample.txt',
      ' sample.txt',
      'sample.txt ',
      '" sample.txt"',
      'folder / sample.txt',
    ];
    const history = createMemoryHistory({
      initialEntries: paths.map(
        (path) => `/files?file=${encodeURIComponent(path)}`,
      ),
      initialIndex: 0,
    });
    const query = createQueryParams({ history });
    const apply = vi.fn();
    const unmount = new AbortController();
    new FilesPageQuerySync(
      { query } as unknown as Workspace,
      () => ({ branch: null, commit: null, file: null }),
      apply,
      () => true,
      false,
      unmount.signal,
    );
    for (const path of paths.slice(1)) {
      history.forward();
      expect(apply).toHaveBeenLastCalledWith(
        expect.objectContaining({ file: path }),
      );
    }
    for (const path of paths.slice(0, -1).reverse()) {
      history.back();
      expect(apply).toHaveBeenLastCalledWith(
        expect.objectContaining({ file: path }),
      );
    }
    expect(new Set(paths.map(displayGitPath)).size).toBe(paths.length);
    unmount.abort();
  });
  it('keeps drafts on cancelled Back and replays only the confirmed Forward once', async () => {
    const { operations, history } = editor();
    operations.edited();
    history.back();
    expect(history.location.pathname).toBe('/files');
    expect(operations.discarding).toBe(true);
    operations.dismiss();
    expect(operations.dirty).toBe(true);
    expect(operations.discarding).toBe(false);
    history.forward();
    history.back();
    expect(history.location.pathname).toBe('/files');
    operations.discard();
    await Promise.resolve();
    expect(history.location.pathname).toBe('/after');
    expect(operations.mode).toBeNull();
    expect(operations.dirty).toBe(false);
    history.back();
    expect(history.location.pathname).toBe('/files');
  });
  it('forgets cancelled navigation when dismissing the editor separately', async () => {
    const { operations, history } = editor();
    operations.edited();
    history.push('/other');
    operations.dismiss();
    operations.dismiss();
    operations.discard();
    await Promise.resolve();
    expect(history.location.pathname).toBe('/files');
    expect(operations.mode).toBeNull();
    history.push('/other');
    expect(history.location.pathname).toBe('/other');
  });
  it('ignores navigation during a write and always releases on unmount', () => {
    const { operations, history, unmount } = editor();
    runInAction(() => {
      operations.writing = true;
    });
    history.back();
    expect(history.location.pathname).toBe('/files');
    expect(operations.discarding).toBe(false);
    unmount.abort();
    history.back();
    expect(history.location.pathname).toBe('/before');
  });
});
