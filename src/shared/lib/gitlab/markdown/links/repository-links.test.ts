import { describe, expect, it } from 'vitest';
import { parseBlobLocation } from '../../links/blob';
import { repositoryPaths } from './repository-paths';

const base = 'https://gitlab.example/install';
const project = 'group/team/sdk';
const blob = `${base}/${project}/-/blob/main`;
const anchor = 'новый-микрофронт';
const hash = `#${encodeURIComponent(anchor)}`;
const path = 'packages/mf/docs/dev-stand.md';
const file = { ref: 'main', filePath: 'packages/mf/README.md' };
const { resolveLink: resolve } = repositoryPaths(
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

describe('repository Markdown images', () => {
  const nested = { filePath: 'docs/start/README.md', ref: 'feature/docs' };
  const paths = repositoryPaths('', base, project, nested);
  const resolveImage = (src: string, canonical?: string | null) =>
    paths.resolveImage(src, canonical)?.path;

  it.each(['blob', 'raw'])(
    'recovers a nested README image from a GitLab %s URL without a canonical path',
    (route) => {
      const image = 'docs/assets/nova-with-spectra.png';
      const readme = repositoryPaths(
        `![MF DevTools](${image})`,
        base,
        project,
        file,
      );
      const url = `/install/${project}/-/${route}/main/${image}`;
      expect(readme.resolveImage(url)?.path).toBe(`packages/mf/${image}`);
      expect(
        readme.resolveImage(
          `${base}/${project}/-/${route}/main/packages/mf/${image}`,
        )?.path,
      ).toBe(`packages/mf/${image}`);
    },
  );

  it('matches reference images at the default branch while viewing a commit', () => {
    const doc = repositoryPaths(
      '![Screenshot][shot]\n\n[shot]: ../assets/Screen%20shot.png?raw=1',
      base,
      project,
      { ...nested, ref: 'a'.repeat(40) },
    );
    const url = `${base}/${project}/-/blob/main/assets/Screen%20shot.png`;
    expect(doc.resolveImage(url)?.path).toBe('docs/assets/Screen shot.png');
    expect(doc.resolveLink(url)).toBeUndefined();
    expect(
      doc.resolveImage(url.replace('gitlab.example', 'cdn.example')),
    ).toBeUndefined();
    expect(
      doc.resolveImage(url.replace(project, 'other/project')),
    ).toBeUndefined();
  });

  it('keeps explicit root images separate from links and code examples', () => {
    const doc = repositoryPaths(
      '[logo](assets/logo.svg)\n\n`![logo](assets/logo.svg)`',
      base,
      project,
      nested,
    );
    const url = `${base}/${project}/-/blob/feature/docs/assets/logo.svg`;
    expect(doc.resolveLink(url)?.path).toBe('docs/start/assets/logo.svg');
    expect(doc.resolveImage(url)?.path).toBe('assets/logo.svg');
  });

  it('resolves relative paths from the Markdown file and decodes the image name', () => {
    expect(resolveImage('../assets/Screen%20shot.png?raw=1')).toBe(
      'docs/assets/Screen shot.png',
    );
    expect(resolveImage('./image.svg')).toBe('docs/start/image.svg');
  });

  it('uses the original relative path when GitLab rendered from the root', () => {
    expect(
      resolveImage(
        `${base}/${project}/-/raw/main/assets/logo.svg`,
        'assets/logo.svg',
      ),
    ).toBe('docs/start/assets/logo.svg');
    expect(
      resolveImage('data:image/gif;base64,R0lGODlhAQABAAD/', 'assets/logo.svg'),
    ).toBe('docs/start/assets/logo.svg');
  });

  it('recognizes raw images on the same project and ref, but leaves other URLs alone', () => {
    expect(
      resolveImage(`${base}/${project}/-/raw/feature%2Fdocs/images/logo.svg`),
    ).toBe('images/logo.svg');
    expect(resolveImage('https://cdn.example/images/logo.svg')).toBeUndefined();
    expect(resolveImage('bad%ZZ.png')).toBeUndefined();
    expect(resolveImage('bad%00.png')).toBeUndefined();
    expect(
      resolveImage(`${base}/other/project/-/raw/feature/docs/logo.svg`),
    ).toBeUndefined();
    expect(
      resolveImage(`${base}/${project}/-/raw/main/logo.svg`),
    ).toBeUndefined();
  });
});
