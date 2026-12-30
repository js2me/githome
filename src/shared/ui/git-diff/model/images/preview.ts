import { checkPreviewSize } from '@/shared/lib/diff/images/limits';
import { getImageMimeType } from '@/shared/lib/image-path';

export interface ImageSize {
  width: number;
  height: number;
}

export class MissingLfsImage extends Error {}

// Never expose repository SVG as a navigable URL. The detached image decoder
// disables scripts and external resources. Only pixels leave that context.
async function snapshot(image: HTMLImageElement, { width, height }: ImageSize) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No image context');
    context.drawImage(image, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject()),
        'image/png',
      ),
    );
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function prepareImage(
  path: string,
  blob: Blob,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  checkPreviewSize(blob.size);
  if (
    blob.size <= 1024 &&
    /^version https:\/\/(?:git-lfs|hawser)\.github\.com\/spec\/v1\r?\n/.test(
      await blob.text(),
    )
  ) {
    throw new MissingLfsImage();
  }
  signal.throwIfAborted();
  const type = getImageMimeType(path);
  if (!type) throw new Error('Unknown image format');
  const svg =
    type === 'image/svg+xml' || blob.type.split(';')[0] === 'image/svg+xml';
  const source = blob.slice(0, blob.size, svg ? 'image/svg+xml' : type);
  const image = new Image();
  const url = URL.createObjectURL(source);
  let onAbort: () => void;
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = reject;
      onAbort = () => reject(signal.reason);
      signal.addEventListener('abort', onAbort, { once: true });
      image.decoding = 'async';
      image.src = url;
    });
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) throw new Error('Invalid image size');
    checkPreviewSize(blob.size, width, height);
    signal.throwIfAborted();
    await image.decode();
    signal.throwIfAborted();
    const preview = svg ? await snapshot(image, { width, height }) : source;
    return { width, height, bytes: blob.size, preview };
  } finally {
    signal.removeEventListener('abort', onAbort!);
    image.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}
