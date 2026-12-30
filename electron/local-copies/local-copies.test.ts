import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listChanges, readDiff } from './changes';
import { checkoutRoot, inspectCheckout } from './checkout';
import { listFiles, readWorkingFile } from './files';
import { LocalCopyStore } from './store';

let sandbox: string;
let root: string;
const git = (...args: string[]) =>
  execFileSync(
    'git',
    [
      '-C',
      root,
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.com',
      '-c',
      'commit.gpgsign=false',
      ...args,
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  ).trim();

beforeEach(async () => {
  sandbox = await mkdtemp(path.join(tmpdir(), 'githome-local-copy-'));
  root = path.join(sandbox, 'checkout');
  await mkdir(root);
  git('init', '-q', '--template=', '-b', 'feature');
  await writeFile(path.join(root, 'demo.txt'), 'base\n');
  await writeFile(path.join(root, '.gitignore'), '*.ignore\n');
  git('add', '.');
  git('commit', '-qm', 'base');
});

afterEach(async () => {
  if (sandbox) await rm(sandbox, { recursive: true, force: true });
});

const scope = { connectionId: 'test', projectId: 37 };

describe('local Git copies', () => {
  it('resolves a nested folder in a worktree and reads the checked-out branch and remote', async () => {
    const worktree = path.join(sandbox, 'linked');
    git('remote', 'add', 'origin', 'https://user:secret@gitlab.example/git/company/demo.git');
    git('worktree', 'add', '-b', 'local-name', worktree);
    git('config', 'branch.local-name.remote', 'origin');
    git('config', 'branch.local-name.merge', 'refs/heads/feature');
    await mkdir(path.join(worktree, 'nested'));
    const canonical = await checkoutRoot(path.join(worktree, 'nested'));
    const entry = { ...scope, id: 'worktree', path: canonical };
    expect(await inspectCheckout(entry)).toEqual({
      entry,
      branch: 'local-name',
      head: git('rev-parse', 'HEAD'),
      tracking: { remote: 'origin', branch: 'feature' },
      remotes: [
        {
          name: 'origin',
          transport: 'web',
          host: 'gitlab.example',
          origin: 'https://gitlab.example',
          path: 'git/company/demo',
        },
      ],
    });
    await expect(checkoutRoot(sandbox)).rejects.toMatchObject({ code: 'notRepository' });
    git('checkout', '--detach', 'HEAD');
    expect((await inspectCheckout({ ...entry, path: await checkoutRoot(root) })).branch).toBeNull();
  });

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'distinguishes inaccessible folders from invalid Git repositories',
    async () => {
      await chmod(root, 0);
      try {
        await expect(checkoutRoot(root)).rejects.toMatchObject({ code: 'folderUnavailable' });
      } finally {
        await chmod(root, 0o700);
      }
    },
  );

  it('persists scoped entries, deduplicates the canonical path and forgets entries', async () => {
    const file = path.join(sandbox, 'copies.json');
    const store = new LocalCopyStore(file);
    const entry = store.prepare(scope, await checkoutRoot(root));
    expect(store.list(scope)).toEqual([]);
    store.remember(entry.id);
    expect(store.prepare(scope, entry.path)).toEqual(entry);
    const reloaded = new LocalCopyStore(file);
    expect(reloaded.list(scope)).toEqual([entry]);
    expect(reloaded.list({ ...scope, projectId: 38 })).toEqual([]);
    reloaded.forget(entry.id);
    expect(new LocalCopyStore(file).list(scope)).toEqual([]);
  });

  it('separates staged and working changes without including ignored files or executing filters', async () => {
    expect(await listChanges(root)).toEqual([]);
    await writeFile(path.join(root, 'demo.txt'), 'index\n');
    git('add', 'demo.txt');
    await writeFile(path.join(root, 'demo.txt'), 'worktree\n');
    await writeFile(path.join(root, 'new file.txt'), 'new\n');
    await writeFile(path.join(root, 'binary.bin'), Buffer.from([0, 1]));
    await writeFile(path.join(root, 'secret.ignore'), 'omitted');
    await writeFile(path.join(root, '.gitattributes'), 'demo.txt filter=custom\n');
    git('config', 'filter.custom.clean', 'exit 7');
    git('config', 'filter.custom.required', 'true');
    const staged = { group: 'staged', path: 'demo.txt', status: 'modified' } as const;
    const unstaged = { ...staged, group: 'unstaged' } as const;
    const untracked = { group: 'unstaged', path: 'new file.txt', status: 'untracked' } as const;
    const changes = await listChanges(root);
    expect(changes).toEqual(expect.arrayContaining([staged, unstaged, untracked]));
    expect(changes.some(({ path }) => path === 'secret.ignore')).toBe(false);
    expect(await readDiff(root, staged)).toEqual({
      kind: 'text',
      text: expect.stringContaining('-base\n+index'),
    });
    expect(await readDiff(root, unstaged)).toEqual({
      kind: 'text',
      text: expect.stringContaining('-index\n+worktree'),
    });
    expect(await readDiff(root, untracked)).toEqual({
      kind: 'text',
      text: expect.stringContaining('+new'),
    });
    expect(await readDiff(root, { ...untracked, path: 'binary.bin' })).toEqual({ kind: 'binary' });
    expect(await listFiles(root)).toEqual(expect.arrayContaining(['demo.txt', 'new file.txt']));
    expect(await listFiles(root)).not.toContain('secret.ignore');
    expect(await readWorkingFile(root, 'demo.txt')).toEqual({ kind: 'text', text: 'worktree\n' });
    await expect(readWorkingFile(root, '../copies.json')).resolves.toEqual({ kind: 'unavailable' });
  });

  it('lists a merge conflict once and reports deletions and renames', async () => {
    git('switch', '-c', 'other');
    await writeFile(path.join(root, 'demo.txt'), 'other\n');
    git('commit', '-qam', 'other');
    git('switch', 'feature');
    await writeFile(path.join(root, 'demo.txt'), 'feature\n');
    git('commit', '-qam', 'feature');
    expect(() => git('merge', 'other')).toThrow();
    expect(await listChanges(root)).toEqual([
      { group: 'unstaged', path: 'demo.txt', status: 'conflict' },
    ]);
    git('merge', '--abort');
    git('mv', 'demo.txt', 'renamed.txt');
    await rm(path.join(root, 'renamed.txt'));
    expect(await listChanges(root)).toEqual([
      { group: 'staged', path: 'renamed.txt', oldPath: 'demo.txt', status: 'renamed' },
      { group: 'unstaged', path: 'renamed.txt', status: 'deleted' },
    ]);
  });

  it.skipIf(process.platform === 'win32')(
    'does not follow a symlink out of the selected directory',
    async () => {
      const outside = path.join(sandbox, 'outside.txt');
      await writeFile(outside, 'outside');
      await symlink(outside, path.join(root, 'link'));
      expect(await readWorkingFile(root, 'link')).toEqual({ kind: 'unavailable' });
    },
  );
});
