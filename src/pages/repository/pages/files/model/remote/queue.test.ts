import { describe, expect, it, vi } from 'vitest';
import { CommitQueue, readEdits } from './queue';
import { type FileEdit, RemoteRepository } from './repository';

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
