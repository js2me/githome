// A pair of 16 megapixel bitmaps can already require 128 MiB when decoded.
// Check compressed bytes at the transport boundary as well as on cache hits.
export const MAX_IMAGE_BYTES = 32 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 16 * 1024 * 1024;
export const MAX_IMAGE_EDGE = 16384;

export class ImagePreviewLimit extends Error {}

export function checkPreviewSize(size: number, width = 0, height = 0) {
  if (
    size > MAX_IMAGE_BYTES ||
    width > MAX_IMAGE_EDGE ||
    height > MAX_IMAGE_EDGE ||
    width * height > MAX_IMAGE_PIXELS
  )
    throw new ImagePreviewLimit();
}

export async function readImagePreview(response: Response): Promise<Blob> {
  const reader = response.body?.getReader();
  if (!reader) {
    const blob = await response.blob();
    checkPreviewSize(blob.size);
    return blob;
  }
  try {
    checkPreviewSize(Number(response.headers.get('Content-Length')));
    let bytes = 0;
    const chunks: BlobPart[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      checkPreviewSize(bytes);
      chunks.push(value);
    }
    return new Blob(chunks, {
      type: response.headers.get('Content-Type') ?? '',
    });
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}
