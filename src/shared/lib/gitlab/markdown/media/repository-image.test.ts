import { describe, expect, it } from 'vitest';
import { resolveRepositoryImage } from './repository-image';

const gitlab = 'https://gitlab.example/install';
const project = 'team/nested/project';
const file = { filePath: 'docs/start/README.md', ref: 'feature/docs' };
const resolve = (src: string, canonical: string | null = null) =>
  resolveRepositoryImage(src, canonical, gitlab, project, file);

describe('resolveRepositoryImage', () => {
  it('resolves relative paths from the Markdown file and decodes the image name', () => {
    expect(resolve('../assets/Screen%20shot.png?raw=1')).toBe(
      'docs/assets/Screen shot.png',
    );
    expect(resolve('./image.svg')).toBe('docs/start/image.svg');
  });

  it('uses the original relative path when GitLab rendered from the root', () => {
    expect(
      resolve(
        `${gitlab}/${project}/-/raw/main/assets/logo.svg`,
        'assets/logo.svg',
      ),
    ).toBe('docs/start/assets/logo.svg');
  });

  it('recognizes raw images on the same project and ref, but leaves other URLs alone', () => {
    expect(
      resolve(`${gitlab}/${project}/-/raw/feature%2Fdocs/images/logo.svg`),
    ).toBe('images/logo.svg');
    expect(resolve('https://cdn.example/images/logo.svg')).toBeUndefined();
    expect(
      resolve(`${gitlab}/other/project/-/raw/feature/docs/logo.svg`),
    ).toBeUndefined();
    expect(resolve(`${gitlab}/${project}/-/raw/main/logo.svg`)).toBeUndefined();
  });
});
