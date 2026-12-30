import { describe, expect, it } from 'vitest';
import { avatarAccept, equalPictures, validateAvatar } from './file';

const png = '\x89PNG\r\n\x1a\n';
const file = (ext: string, signature: string, size = 32) => {
  const bytes = new Uint8Array(size);
  bytes.set([...signature].map((char) => char.charCodeAt(0)));
  return new File([bytes], `project.${ext}`);
};

describe('GitLab avatar formats', () => {
  it.each([
    ['png', png],
    ['gif', 'GIF89a'],
    ['gif', 'GIF87a'],
    ['jpg', '\xff\xd8\xff'],
    ['jpeg', '\xff\xd8\xff'],
    ['avif', '\x00\x00\x00 ftypavif'],
    ['bmp', 'BM'],
    ['ico', '\x00\x00\x01\x00'],
    ['tiff', 'II*\x00'],
    ['tiff', 'MM\x00*'],
    ['webp', 'RIFF\x00\x00\x00\x00WEBP'],
  ])(
    'checks %s by content without relying on OS MIME type',
    async (ext, signature) => {
      expect(avatarAccept.split(',')).toContain(`.${ext}`);
      await expect(
        validateAvatar(file(ext.toUpperCase(), signature)),
      ).resolves.toBe(ext === 'jpg' ? 'jpeg' : ext);
    },
  );
  it('accepts exactly 200 KiB and rejects larger files', async () => {
    await expect(validateAvatar(file('png', png, 204800))).resolves.toBe('png');
    await expect(
      validateAvatar(file('png', png, 204801)),
    ).rejects.toMatchObject({ key: 'resourceAvatar.size' });
  });
  it.each([
    ['svg', '<svg></svg>'],
    ['png', '<svg></svg>'],
    ['gif', png],
    ['png.svg', png],
    ['png', ''],
    ['webp', 'RIFF....WAVE'],
  ])('rejects unsupported or mismatched %s files', async (ext, signature) => {
    await expect(validateAvatar(file(ext, signature))).rejects.toMatchObject({
      key: 'resourceAvatar.invalid',
    });
  });
  it('compares the contents even when name and size are unchanged', async () => {
    const a = file('gif', 'GIF89a');
    expect(await equalPictures(a, file('gif', 'GIF89a'))).toBe(true);
    expect(await equalPictures(a, file('gif', 'GIF87a'))).toBe(false);
    expect(await equalPictures(a, null)).toBe(false);
  });
});
