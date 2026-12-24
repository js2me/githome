import { expect, it, vi } from 'vitest';
import type {
  DiffDecorationRequest,
  DiffDecorationResponse,
  DiffGrammarPreload,
} from './protocol';

it('keeps distinct grammar checkpoints for hidden and visible chunks', async () => {
  const port = {
    onmessage: undefined as
      | ((event: { data: DiffDecorationRequest | DiffGrammarPreload }) => void)
      | undefined,
    postMessage: (_response: DiffDecorationResponse) => {},
  };
  vi.stubGlobal('self', port);
  const run = (start: number, lines: string[], emit: boolean, id = 'old') =>
    new Promise<DiffDecorationResponse>((resolve) => {
      port.postMessage = resolve;
      port.onmessage?.({
        data: {
          type: 'syntax',
          id,
          start,
          language: 'typescript',
          theme: 'tokyo-night-light',
          lines,
          emit,
        },
      });
    });
  try {
    await import('./worker');
    // No preload response should be mistaken for the first chunk, and the
    // open comment must not leak into any real stream.
    port.onmessage?.({
      data: {
        type: 'preload',
        sample: '/*',
        language: 'typescript',
        theme: 'tokyo-night-light',
      },
    });
    const code = 'const x = 1;';
    const plain = await run(0, [code], true, 'new');
    expect(plain).toMatchObject({ type: 'syntax' });
    const hidden = await run(0, Array(255).fill('').concat('/*'), false);
    expect(hidden).toEqual({ type: 'syntax', tokens: [] });
    await run(256, [code, '*/'], false);
    expect(await run(258, [code], true)).toEqual(plain);
    const comment = await run(256, [code], true);
    expect(comment).toEqual({
      type: 'syntax',
      tokens: [[expect.objectContaining({ content: code })]],
    });
    expect(comment).not.toEqual(plain);
    expect(await run(256, [code], true, 'new')).toEqual({
      type: 'missing-state',
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
