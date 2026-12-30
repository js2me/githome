import { observable, runInAction } from '@xmob/core';
import { describe, expect, it, vi } from 'vitest';
import { FileTabQueues } from '@/features/workspace-navigation/model/tabs/file-tab-queues';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { CommitQueue, isStagedText, readEdits } from './queue';
import { type FileEdit, RemoteRepository } from './repository';
import { fileQueues } from './session';

const signal = new AbortController().signal;
const api = new RemoteRepository(
  { id: 'test', gitlabUrl: 'https://gitlab.example', gitToken: 'fake' },
  42,
  signal,
);
function draft() {
  const data = new FormData();
  data.set('message', 'Batch');
  data.set('branch', 'topic');
  return data;
}
describe('GitLab commit queue', () => {
  it('prompts on unload while any tab still has staged files', () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const canUnload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      Object.defineProperty(event, 'returnValue', { writable: true });
      return target.dispatchEvent(event);
    };
    try {
      const navTree = observable({ items: [{ id: 'a' }, { id: 'b' }] });
      const stores = { navTree, settings: { connections: [api.connection] } };
      const navigation = { files: { queues: new FileTabQueues() } };
      const sessions = fileQueues({
        stores,
        navigation,
      } as unknown as Workspace);
      const first = new CommitQueue('main');
      const second = new CommitQueue('feature');
      sessions.set('one', 'a', api.connection, first);
      sessions.set('two', 'b', api.connection, second);
      expect(canUnload()).toBe(true);
      for (const queue of [first, second]) {
        queue.add(
          [{ action: 'create', file_path: 'draft', content: 'hello' }],
          draft(),
        );
      }
      expect(canUnload()).toBe(false);
      first.remove(first.actions[0]);
      expect(canUnload()).toBe(false);
      runInAction(() => {
        navTree.items.pop();
      });
      expect(canUnload()).toBe(true);
      first.add(
        [{ action: 'create', file_path: 'draft', content: 'hello' }],
        draft(),
      );
      expect(canUnload()).toBe(false);
      first.remove(first.actions[0]);
      expect(canUnload()).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('keeps distinct paths that differ only in whitespace', async () => {
    const data = draft();
    const oldPath = ' sample.txt';
    const newPath = 'sample.txt ';
    data.set('path', newPath);
    const move = await readEdits(
      'move',
      data,
      oldPath,
      { content: '', last_commit_id: 'abc' },
      signal,
    );
    expect(move).toEqual([
      {
        action: 'move',
        file_path: newPath,
        previous_path: oldPath,
        last_commit_id: 'abc',
      },
    ]);
    const create = await readEdits('create', data, '', undefined, signal);
    expect(create[0].file_path).toBe(newPath);
    data.set('path', ' directory /');
    data.append('upload', new File(['1'], oldPath));
    data.append('upload', new File(['2'], newPath));
    const upload = await readEdits('upload', data, '', undefined, signal);
    expect(upload.map((item) => item.file_path)).toEqual([
      ' directory / sample.txt',
      ' directory /sample.txt ',
    ]);
  });
  it('retains staged changes across route remounts and releases them on tab close or credential rotation', () => {
    const first = { ...api.connection, credentialsRevision: 'v1' };
    const second = { ...first, id: 'other' };
    const navTree = observable({
      items: [{ id: 'first' }, { id: 'second' }, { id: 'third' }],
    });
    const settings = observable({ connections: [first, second] });
    const workspace = {
      stores: { settings, navTree },
      navigation: { files: { queues: new FileTabQueues() } },
    } as unknown as Workspace;
    const queue = new CommitQueue('main');
    queue.add(
      [{ action: 'create', file_path: 'readme', content: 'hello' }],
      draft(),
    );
    const sessions = fileQueues(workspace);
    sessions.set('one', 'first', first, queue);
    sessions.set('two', 'second', first, new CommitQueue('other'));
    sessions.set('three', 'third', second, new CommitQueue('main'));
    expect(fileQueues(workspace).get('one')).toBe(queue);
    runInAction(() => {
      navTree.items.splice(1, 1);
    });
    expect(sessions.get('one')).toBe(queue);
    expect(sessions.get('two')).toBeUndefined();
    runInAction(() => {
      settings.connections[0].credentialsRevision = 'v2';
    });
    expect(sessions.get('one')).toBeUndefined();
    expect(sessions.get('three')?.base).toBe('main');
    runInAction(() => {
      settings.connections.pop();
    });
    expect(sessions.get('three')).toBeUndefined();
  });
  it('confirms only the affected tabs and retains every staged branch after cancellation', () => {
    const queues = new FileTabQueues();
    const stores = {
      navTree: observable({ items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }),
      settings: { connections: [api.connection] },
    };
    const session = fileQueues({
      stores,
      navigation: { files: { queues } },
    } as unknown as Workspace);
    const stage = (tab: string, branch: string) => {
      const queue = new CommitQueue(branch);
      queue.add(
        [{ action: 'create', file_path: 'a', content: 'private' }],
        draft(),
      );
      session.set(tab + branch, tab, api.connection, queue);
      return queue;
    };
    const main = stage('a', 'main');
    const other = stage('a', 'dev');
    const excluded = stage('b', 'main');
    expect(queues.count('a')).toBe(2);
    expect(queues.count('b')).toBe(1);
    const close = vi.fn(() => {
      stores.navTree.items = stores.navTree.items.filter(
        ({ id }) => id === 'b',
      );
    });
    const targets = new Set(['a', 'c']);
    queues.requestClose(targets, close, true);
    expect(queues.pending?.others).toBe(true);
    expect(
      queues.pending?.queues.map(({ base, branch, count }) => [
        base,
        branch,
        count,
      ]),
    ).toEqual([
      ['main', 'topic', 1],
      ['dev', 'topic', 1],
    ]);
    expect(JSON.stringify(queues.pending)).not.toContain('private');
    queues.cancel();
    queues.confirm();
    expect(close).not.toHaveBeenCalled();
    expect(session.get('amain')).toBe(main);
    expect(session.get('adev')).toBe(other);
    queues.requestClose(targets, close, true);
    main.setBranch('other');
    queues.confirm();
    expect(close).not.toHaveBeenCalled();
    queues.requestClose(targets, close, true);
    queues.confirm();
    queues.confirm();
    expect(close).toHaveBeenCalledOnce();
    expect(session.get('amain')).toBeUndefined();
    expect(session.get('adev')).toBeUndefined();
    expect(session.get('bmain')).toBe(excluded);
    expect(queues.count('a')).toBe(0);
    excluded.remove(excluded.actions[0]);
    const closeEmpty = vi.fn();
    queues.requestClose(new Set(['b']), closeEmpty);
    expect(closeEmpty).toHaveBeenCalledOnce();
    expect(queues.pending).toBeUndefined();
  });
  it('batches binary uploads, retains the selected folder, and removes individual entries', async () => {
    const data = draft();
    data.set('path', 'docs/');
    data.append('upload', new File([new Uint8Array([0, 255, 17])], 'a.bin'));
    data.append('upload', new File(['hello'], 'b.txt'));
    const edits = await readEdits('upload', data, '', undefined, signal);
    expect(edits).toEqual([
      {
        action: 'create',
        file_path: 'docs/a.bin',
        content: 'AP8R',
        encoding: 'base64',
      },
      {
        action: 'create',
        file_path: 'docs/b.txt',
        content: 'aGVsbG8=',
        encoding: 'base64',
      },
    ]);
    const queue = new CommitQueue('main');
    queue.add(edits, data);
    queue.remove(edits[0]);
    expect(queue.actions).toEqual([edits[1]]);
  });
  it('rejects a whole batch on a collision with either end of a rename', () => {
    const queue = new CommitQueue('main');
    const move: FileEdit = {
      action: 'move',
      file_path: 'new',
      previous_path: 'old',
      last_commit_id: 'abc',
    };
    queue.add([move], draft());
    for (const path of ['new', 'old']) {
      expect(() =>
        queue.add(
          [
            { action: 'create', file_path: 'safe', content: 'hello' },
            { action: 'delete', file_path: path, last_commit_id: 'abc' },
          ],
          new FormData(),
        ),
      ).toThrow();
      expect(queue.actions).toEqual([move]);
    }
  });
  it('updates only staged text and preserves its tracked revision, line endings and MR choice', () => {
    const queue = new CommitQueue('stable');
    const fields = draft();
    fields.set('openRequest', 'on');
    const update: FileEdit = {
      action: 'update',
      file_path: ' docs/guide.md ',
      last_commit_id: 'original-sha',
      content: 'a\r\nb\r\n',
    };
    const upload: FileEdit = {
      action: 'create',
      file_path: 'blob',
      content: 'AAAA',
      encoding: 'base64',
    };
    const create: FileEdit = {
      action: 'create',
      file_path: 'empty',
      content: '',
    };
    queue.add([upload, update], fields);
    queue.add([create], new FormData());
    expect(isStagedText(update)).toBe(true);
    expect(isStagedText(upload)).toBe(false);
    expect(isStagedText(create)).toBe(true);
    queue.updateText(update, 'a\nchanged\n');
    queue.updateText(create, 'created');
    expect(() => queue.updateText(update, 'stale')).toThrow();
    expect(() => queue.updateText(upload, 'binary')).toThrow();
    expect(queue.actions).toEqual([
      upload,
      { ...update, content: 'a\r\nchanged\r\n' },
      { ...create, content: 'created' },
    ]);
    expect(queue.message).toBe('Batch');
    expect(queue.branch).toBe('topic');
    expect(queue.openRequest).toBe(true);
    queue.setBranch('stable');
    expect(queue.openRequest).toBe(false);
  });
  it('keeps failed changes, retries atomically and clears only on confirmed success', async () => {
    const queue = new CommitQueue('main');
    const edits: FileEdit[] = [
      { action: 'create', file_path: 'a', content: 'x' },
      { action: 'update', file_path: 'b', content: 'y', last_commit_id: 'sha' },
    ];
    queue.add(edits, draft());
    const commit = vi
      .spyOn(api, 'commit')
      .mockRejectedValueOnce(new Error('conflict'))
      .mockResolvedValueOnce({ id: 'abc' } as Awaited<
        ReturnType<typeof api.commit>
      >);
    try {
      await expect(queue.submit(api, draft())).rejects.toThrow('conflict');
      expect(queue.actions).toEqual(edits);
      expect(queue.message).toBe('Batch');
      expect(queue.branch).toBe('topic');
      expect(queue.sending).toBe(false);
      const success = queue.submit(api, draft());
      expect(queue.sending).toBe(true);
      queue.remove(edits[0]);
      expect(queue.actions).toEqual(edits);
      await expect(success).resolves.toEqual({
        nextBranch: 'topic',
        nextPath: 'b',
      });
      expect(commit).toHaveBeenCalledTimes(2);
      expect(commit).toHaveBeenLastCalledWith('topic', 'Batch', edits, 'main');
      expect(queue.actions).toEqual([]);
    } finally {
      commit.mockRestore();
    }
  });
});
