import { describe, expect, it, vi } from 'vitest';
import type { RepositoryFilesSource } from '@/shared/lib/repository-files/contracts';
import { serializeAiTarget } from '@/shared/ui/git-diff/ai/model/context';
import {
  fileLineSnapshot,
  resolveSourceAiRevision,
  type SourceAiFile,
} from './source-ai-target';

const sha = 'a'.repeat(40);
const content = 'export const value = 42;\n';
const makeFile = (ref: string) => {
  const loadCommits = vi.fn(async () => ({
    items: [
      {
        id: sha,
        short_id: sha.slice(0, 8),
        author_name: '',
        title: '',
        committed_date: '',
      },
    ],
  }));
  const loadFile = vi.fn(async () => ({ content }));
  const file: SourceAiFile = {
    source: { loadFile, loadCommits } as unknown as RepositoryFilesSource,
    connection: {
      id: 'demo',
      gitlabUrl: 'https://gitlab.test/root',
      gitToken: 'secret',
    },
    repository: 'group/demo',
    path: 'src/file.ts',
    ref,
    branch: 'feature/demo',
    content,
  };
  return { file, loadFile, loadCommits };
};

describe('AI context for source lines', () => {
  it('uses an explicit commit without looking up the branch', async () => {
    const { file, loadCommits, loadFile } = makeFile(sha);
    expect(
      await resolveSourceAiRevision(file, new AbortController().signal),
    ).toBe(sha);
    expect(loadCommits).not.toHaveBeenCalled();
    expect(loadFile).not.toHaveBeenCalled();
  });

  it('verifies that the file at the resolved branch head matches the preview', async () => {
    const { file, loadFile, loadCommits } = makeFile('feature/demo');
    const { signal } = new AbortController();
    expect(await resolveSourceAiRevision(file, signal)).toBe(sha);
    expect(loadCommits).toHaveBeenCalledWith(file.ref, undefined, signal);
    expect(loadFile).toHaveBeenCalledWith(sha, file.path, signal);
    loadFile.mockResolvedValueOnce({ content: 'updated on the server' });
    expect(await resolveSourceAiRevision(file, signal)).toBeUndefined();
  });

  it('serializes the source line and exact commit without exposing credentials or granting write access', () => {
    const { file } = makeFile(sha);
    const fileUrl = `https://gitlab.test/root/group/demo/-/blob/${sha}/src/file.ts#L1`;
    const target = fileLineSnapshot(file, 1, content.trimEnd(), sha, fileUrl);
    if (!target) throw new Error('Expected a valid source target');
    expect(target.context.workspace).toMatchObject({
      repositoryUrl: 'https://gitlab.test/root/group/demo.git',
      revision: sha,
      fetchRef: 'refs/heads/feature/demo',
    });
    expect(target.context.workspace).not.toHaveProperty('push');
    const context = serializeAiTarget(target);
    expect(context).not.toContain('secret');
    expect(JSON.parse(context)).toMatchObject({
      scope: 'source',
      fileUrl,
      checkedOutCommit: sha,
      newPath: file.path,
      selectedLines: ['1', '1'],
      sourceExcerpt: content.trimEnd(),
    });
  });
});
