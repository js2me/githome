import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { devNull, tmpdir } from 'node:os';
import path from 'node:path';
import { onTestFinished } from 'vitest';
import type { LocalCompareRequest } from '../../../src/shared/lib/local-copies/compare';
import { inspectCheckout } from '../checkout';
import { LocalCopyStore } from '../store';
import { compareCheckout, compareFile } from './operations';

export async function repository(format = 'sha1') {
  const folder = await mkdtemp(path.join(tmpdir(), 'githome-compare-'));
  onTestFinished(() => rm(folder, { recursive: true, force: true }));
  const root = await realpath(folder);
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-C',
        root,
        '--literal-pathspecs',
        '-c',
        `core.hooksPath=${devNull}`,
        '-c',
        'user.name=Test User',
        '-c',
        'user.email=test@example.invalid',
        '-c',
        'commit.gpgSign=false',
        ...args,
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    ).trim();
  git('init', '-q', '--template=', `--object-format=${format}`, '-b', 'work');
  const store = new LocalCopyStore(path.join(root, '.git', 'entries.json'));
  const entry = store.register({ connectionId: 'account', projectId: 7 }, root);
  const write = async (name: string, content: string | Buffer) => {
    const file = path.join(root, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  };
  const head = () => git('rev-parse', 'HEAD');
  const commit = (subject: string) => {
    git('add', '-A');
    git('commit', '-qm', subject, '--allow-empty');
    return head();
  };
  const request = async (name: string): Promise<LocalCompareRequest> => ({
    expected: await inspectCheckout(entry),
    target: { kind: 'branch', name, sha: git('rev-parse', `refs/heads/${name}`) },
    reverse: false,
    straight: false,
    page: 1,
  });
  const compare = (input: LocalCompareRequest) => compareCheckout(store, entry.id, input);
  const patch = (input: LocalCompareRequest, file: Parameters<typeof compareFile>[3]) =>
    compareFile(store, entry.id, input, file);
  return { root, git, store, entry, write, head, commit, request, compare, patch };
}
