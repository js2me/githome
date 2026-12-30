import { LocalizedError } from '@/shared/lib/i18n/localized-error';

const signatures = {
  avif: (data: string) =>
    data.startsWith('ftyp', 4) && /avif|avis/.test(data.slice(8)),
  bmp: (data: string) => data.startsWith('BM'),
  gif: (data: string) => /^GIF8[79]a/.test(data),
  ico: (data: string) => data.startsWith('\x00\x00\x01\x00'),
  jpeg: (data: string) => data.startsWith('\xff\xd8\xff'),
  png: (data: string) => data.startsWith('\x89PNG\r\n\x1a\n'),
  tiff: (data: string) =>
    data.startsWith('II\x2a\x00') || data.startsWith('MM\x00\x2a'),
  webp: (data: string) => data.startsWith('RIFF') && data.startsWith('WEBP', 8),
};
export const avatarAccept = [...Object.keys(signatures), 'jpg']
  .map((extension) => `.${extension}`)
  .join(',');

export async function validateAvatar(file: File) {
  if (file.size > 200 * 1024) throw new LocalizedError('resourceAvatar.size');
  const suffix = /\.([a-z]+)$/i.exec(file.name)?.[1].toLowerCase();
  const format = suffix === 'jpg' ? 'jpeg' : suffix;
  if (file.size < 12 || !format || !Object.hasOwn(signatures, format))
    throw new LocalizedError('resourceAvatar.invalid');
  const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  if (
    !signatures[format as keyof typeof signatures](
      String.fromCharCode(...bytes),
    )
  )
    throw new LocalizedError('resourceAvatar.invalid');
  return format;
}

export async function equalPictures(left: Blob | null, right: Blob | null) {
  if (!left || !right) return left === right;
  if (left.size !== right.size) return false;
  const a = new Uint8Array(await left.arrayBuffer());
  const b = new Uint8Array(await right.arrayBuffer());
  return a.every((byte, i) => byte === b[i]);
}
