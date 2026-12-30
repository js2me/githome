import { expect, it, vi } from 'vitest';
import {
  checkPreviewSize,
  ImagePreviewLimit,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_EDGE,
  readImagePreview,
} from './limits';

it('accepts the exact image boundaries and rejects large or extremely wide bitmaps', () => {
  expect(() => checkPreviewSize(MAX_IMAGE_BYTES, 4096, 4096)).not.toThrow();
  expect(() => checkPreviewSize(MAX_IMAGE_BYTES + 1)).toThrow(
    ImagePreviewLimit,
  );
  expect(() => checkPreviewSize(80, 4097, 4096)).toThrow(ImagePreviewLimit);
  expect(() => checkPreviewSize(80, 1, MAX_IMAGE_EDGE + 1)).toThrow(
    ImagePreviewLimit,
  );
  expect(() => checkPreviewSize(80, MAX_IMAGE_EDGE + 1, 1)).toThrow(
    ImagePreviewLimit,
  );
});

it('preserves the bytes and media type of an image stream', async () => {
  const bytes = new Uint8Array([0, 128, 255]);
  const response = new Response(bytes, {
    headers: { 'Content-Type': 'image/png' },
  });
  const blob = await readImagePreview(response);
  expect(blob.type).toBe('image/png');
  expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes);
});

it.each([true, false])(
  'cancels excessive responses even without a reliable Content-Length (header present: %s)',
  async (known) => {
    const cancel = vi.fn();
    const chunk = new Uint8Array(1024 * 1024);
    const response = new Response(
      new ReadableStream({
        pull(controller) {
          controller.enqueue(chunk);
        },
        cancel,
      }),
      {
        headers: known ? { 'Content-Length': String(MAX_IMAGE_BYTES + 1) } : {},
      },
    );
    await expect(readImagePreview(response)).rejects.toThrow(ImagePreviewLimit);
    expect(cancel).toHaveBeenCalledOnce();
  },
);
