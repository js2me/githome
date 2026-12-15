import { describe, expect, it } from 'vitest';
import { parseBlobLocation } from '../../links/blob';
import { repositoryLinkResolver } from './repository-links';

const base = 'https://gitlab.example/install';
const project = 'group/team/sdk';
const blob = `${base}/${project}/-/blob/main`;
const anchor = 'новый-микрофронт';
const hash = `#${encodeURIComponent(anchor)}`;
const path = 'packages/mf/docs/dev-stand.md';
const file = { ref: 'main', filePath: 'packages/mf/README.md' };
const resolve = repositoryLinkResolver(
  `[Добавить](docs/dev-stand.md#${anchor})`,
  base,
  project,
  file,
);

describe('repository Markdown links', () => {
  it('matches relative, expanded and direct links to the same heading', () => {
    for (const link of [
      `docs/dev-stand.md${hash}`,
      `${blob}/docs/dev-stand.md${hash}`,
      `${blob}/${path}${hash}`,
    ]) {
      expect(resolve(link)).toEqual({ path, anchor });
    }
    expect(parseBlobLocation(`${blob}/${path}${hash}`)?.anchor).toBe(anchor);
  });

  it('keeps the current file for local anchors and resolves parent folders', () => {
    expect(resolve(hash)).toEqual({ path: file.filePath, anchor });
    expect(resolve('../my%20file.ts#L12')).toEqual({
      path: 'packages/my file.ts',
      anchor: 'L12',
    });
  });

  it('leaves other hosts, projects and unrelated refs alone', () => {
    expect(resolve('https://example.org/docs/dev-stand.md')).toBeUndefined();
    expect(
      resolve(`${base}/other/project/-/blob/main/docs/dev-stand.md`),
    ).toBeUndefined();
    expect(
      resolve(`${base}/${project}/-/blob/release/file.md`),
    ).toBeUndefined();
    expect(resolve('../bad%ZZ')).toBeUndefined();
  });
});
