import { expect, it, vi } from 'vitest';
import { checkText, readPatchResponse } from './limits';

const signal = new AbortController().signal;

it('cancels an oversized stream even with a missing or inaccurate length', async () => {
  for (const length of [undefined, '1', '4000000']) {
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(2 * 1024 * 1024).fill(65));
        controller.enqueue(Uint8Array.of(10));
      },
      cancel,
    });
    const response = new Response(stream, {
      headers: length ? { 'Content-Length': length } : undefined,
    });
    await expect(readPatchResponse(response, signal)).rejects.toMatchObject({
      key: 'reviewPatch.tooLarge',
    });
    expect(cancel).toHaveBeenCalledOnce();
  }
});

it('keeps multi-byte text intact across chunk boundaries and rejects binary files', async () => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of new TextEncoder().encode('Пример\r\n'))
        controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  await expect(readPatchResponse(new Response(stream), signal)).resolves.toBe(
    'Пример\r\n',
  );
  for (const bytes of [
    Uint8Array.of(0),
    Uint8Array.of(255),
    Uint8Array.of(0xc3),
  ])
    await expect(
      readPatchResponse(new Response(bytes), signal),
    ).rejects.toMatchObject({ key: 'reviewPatch.binary' });
  expect(() =>
    checkText('version https://git-lfs.github.com/spec/v1\n'),
  ).toThrow();
});

it('bounds both line length and line count', () => {
  const text = 'a\n'.repeat(20_000);
  expect(checkText(text)).toBe(text);
  expect(() => checkText(`${text}b`)).toThrow();
  expect(() => checkText('a'.repeat(65537))).toThrow();
});
