import { LocalizedError } from '@/shared/lib/i18n/localized-error';

const FILE_BYTES = 2 * 1024 * 1024;
const FILE_LINES = 20_000;
const LINE_LIMIT = 64 * 1024;

export const tooLarge = () =>
  new LocalizedError('reviewPatch.tooLarge', {
    mb: FILE_BYTES / (1024 * 1024),
    lines: FILE_LINES,
  });

// A proxy can omit Content-Length or supply the size before decompression.
// Stop the stream once either limit is reached, before decoding a large blob.
export async function readPatchResponse(
  response: Response,
  signal: AbortSignal,
  json = false,
) {
  const limit = json ? 4 * FILE_BYTES : FILE_BYTES;
  if (Number(response.headers.get('Content-Length')) > limit) {
    void response.body?.cancel().catch(() => undefined);
    throw tooLarge();
  }
  const reader = response.body?.getReader();
  if (!reader) return '';
  let size = 0;
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const decode = (value?: Uint8Array) => {
    try {
      return decoder.decode(value, { stream: !!value });
    } catch {
      throw new LocalizedError('reviewPatch.binary');
    }
  };
  const chunks: string[] = [];
  try {
    while (true) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw tooLarge();
      if (!json && value.includes(0))
        throw new LocalizedError('reviewPatch.binary');
      chunks.push(decode(value));
    }
    chunks.push(decode());
    return chunks.join('');
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    signal.throwIfAborted();
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export function checkText(content: string, patch = false) {
  if (
    content.includes('\0') ||
    content.startsWith('version https://git-lfs.github.com/spec/v1\n')
  )
    throw new LocalizedError('reviewPatch.binary');
  const lines = patch ? 2 * FILE_LINES + 8 : FILE_LINES;
  let count = 0;
  for (let offset = 0; offset < content.length; ) {
    const next = content.indexOf('\n', offset);
    if (
      ++count > lines ||
      (next < 0 ? content.length : next) - offset > LINE_LIMIT
    )
      throw tooLarge();
    if (next < 0) break;
    offset = next + 1;
  }
  return content;
}
