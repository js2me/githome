import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemoteRepository } from '../remote/repository';
import { resolveFileCommit } from './permalink';

const api = new RemoteRepository(
  { id: 'work', gitlabUrl: 'https://gitlab.test', gitToken: 'fixture' },
  42,
  new AbortController().signal,
);
const sha = 'c'.repeat(40);
const setup = (content: string, commit_id = sha) => {
  vi.spyOn(api, 'snapshot').mockResolvedValue({
    commit_id,
    last_commit_id: 'd'.repeat(40),
    content: btoa(content),
  });
};
afterEach(() => {
  vi.restoreAllMocks();
});
describe('file links when a proxy hides the raw commit header', () => {
  it('uses commit_id instead of last_commit_id when the branch matches the viewer', async () => {
    setup('shown');
    expect(
      await resolveFileCommit(api, 'src/file.txt', 'main', 'shown', null),
    ).toBe(sha);
    expect(api.snapshot).toHaveBeenCalledWith('src/file.txt', 'main');
  });
  it('rejects changed text or an incomplete revision', async () => {
    setup('changed');
    await expect(
      resolveFileCommit(api, 'file', 'main', 'shown', null),
    ).rejects.toThrow();
    setup('shown', 'abcd');
    await expect(
      resolveFileCommit(api, 'file', 'main', 'shown', null),
    ).rejects.toThrow();
  });
  it('compares exact bytes for images, including Git LFS', async () => {
    const image = new Blob(['abc']);
    setup('abc');
    expect(await resolveFileCommit(api, 'a.png', 'main', null, image)).toBe(
      sha,
    );
    setup('def');
    await expect(
      resolveFileCommit(api, 'a.png', 'main', null, image),
    ).rejects.toThrow();
    setup(
      'version https://git-lfs.github.com/spec/v1\noid sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad\nsize 3\n',
    );
    expect(await resolveFileCommit(api, 'a.png', 'main', null, image)).toBe(
      sha,
    );
  });
});
