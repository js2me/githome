import { describe, expect, it } from 'vitest';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import {
  buildChangesTree,
  buildGroupedChangesTree,
} from './build-changes-tree';

const makeChange = (
  overrides: Partial<GitLabMergeRequestChangeDC> = {},
): GitLabMergeRequestChangeDC => ({
  old_path: 'src/model.test.ts',
  new_path: 'src/model.test.ts',
  diff: '@@ -0,0 +1,2 @@\n+first line\n+second line',
  new_file: true,
  renamed_file: false,
  deleted_file: false,
  ...overrides,
});

it('keeps staged and unstaged changes to the same file independently selectable', () => {
  const path = 'cart.ts';
  const change = { old_path: path, new_path: path };
  expect(
    buildChangesTree([
      makeChange({ ...change, localGroup: 'staged' }),
      makeChange({ ...change, localGroup: 'unstaged' }),
    ]),
  ).toMatchObject([
    { id: 'staged\0cart.ts\0cart.ts', path },
    { id: 'unstaged\0cart.ts\0cart.ts', path },
  ]);
});

describe('grouped changes tree', () => {
  it('groups files by purpose in review order', () => {
    const paths = [
      'pnpm-lock.yaml',
      'assets/logo.svg',
      'README.md',
      'tsconfig.json',
      'e2e/hermetic/serve.mjs',
      'playwright.config.ts',
      '.github/workflows/test.yaml',
      'pnpm-workspace.yaml',
      'src/api/client.ts',
      'src/app/config.ts',
      'src/link.test.ts',
      'src/link.ts',
    ];
    const groups = buildGroupedChangesTree(
      paths.map((path) =>
        makeChange({
          old_path: path,
          new_path: path,
          generated_file: path === 'src/api/client.ts',
        }),
      ),
    );

    expect(groups).toMatchObject([
      {
        category: 'implementation',
        fileCount: 2,
        children: [
          {
            path: 'src',
            children: [{ path: 'src/app' }, { path: 'src/link.ts' }],
          },
        ],
      },
      { category: 'tests', children: [{ path: 'src' }] },
      {
        category: 'e2e',
        children: [
          { name: 'e2e/hermetic', path: 'e2e/hermetic' },
          { path: 'playwright.config.ts' },
        ],
      },
      { category: 'configuration', children: [{ path: 'tsconfig.json' }] },
      { category: 'ci', children: [{ path: '.github/workflows' }] },
      {
        category: 'dependencies',
        children: [{ path: 'pnpm-lock.yaml' }, { path: 'pnpm-workspace.yaml' }],
      },
      { category: 'docs', children: [{ path: 'README.md' }] },
      { category: 'assets', children: [{ path: 'assets' }] },
      { category: 'generated', children: [{ path: 'src/api' }] },
    ]);
  });

  it('compacts an entire chain of folders without changing the file path', () => {
    const path = 'packages/web/src/features/alerts/index.ts';
    expect(
      buildGroupedChangesTree([makeChange({ old_path: path, new_path: path })]),
    ).toMatchObject([
      {
        category: 'implementation',
        children: [
          {
            name: 'packages/web/src/features/alerts',
            children: [{ path }],
          },
        ],
      },
    ]);
  });

  it('uses the old path for deletions and the new path for renames', () => {
    const groups = buildGroupedChangesTree([
      makeChange({
        old_path: 'old.spec.ts',
        new_path: '',
        deleted_file: true,
        new_file: false,
      }),
      makeChange({
        old_path: 'manual.ts',
        new_path: 'manual.md',
        renamed_file: true,
        new_file: false,
      }),
    ]);

    expect(groups).toMatchObject([
      {
        category: 'tests',
        children: [{ path: 'old.spec.ts', status: 'deleted' }],
      },
      {
        category: 'docs',
        children: [{ path: 'manual.md', status: 'renamed' }],
      },
    ]);
  });
});

describe('buildChangesTree line stats', () => {
  it('parses diff stats when GitLab metadata reports zero lines', () => {
    const [folder] = buildChangesTree([
      makeChange({ added_lines: 0, removed_lines: 0 }),
    ]);

    expect(folder.type).toBe('folder');
    if (folder.type !== 'folder') {
      return;
    }

    expect(folder.children[0]).toMatchObject({ additions: 2, deletions: 0 });
  });

  it('keeps larger server counts for collapsed or partial diffs', () => {
    const [folder] = buildChangesTree([
      makeChange({ added_lines: 20, removed_lines: 4 }),
    ]);

    expect(folder.type).toBe('folder');
    if (folder.type !== 'folder') {
      return;
    }

    expect(folder.children[0]).toMatchObject({ additions: 20, deletions: 4 });
  });
});
