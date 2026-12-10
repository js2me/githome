import type { GrammarState } from 'shiki/core';
import { computeWordDiffSegments } from '@/shared/lib/diff/compute-word-diff';
import { computeVSCodeInlineSegments } from '@/shared/lib/diff/engines/vscode-inline';
import { syntaxHighlighter } from '../syntax-highlighter';
import type { DiffDecorationRequest, DiffDecorationResponse } from './protocol';

const grammars = new Map<string, { offset: number; state?: GrammarState }>();

const run = async (
  request: DiffDecorationRequest,
): Promise<DiffDecorationResponse> => {
  if (request.type === 'words') {
    const compute =
      request.engine === 'classic'
        ? computeWordDiffSegments
        : computeVSCodeInlineSegments;
    return {
      type: 'words',
      words: request.pairs.map(({ oldText, newText, variant }) =>
        compute(oldText, newText, variant),
      ),
    };
  }
  const previous = grammars.get(request.id);
  // An evicted grammar needs its prefix replayed, not a fresh grammar mid-hunk.
  if (request.start && previous?.offset !== request.start)
    return { type: 'missing-state' };
  const result = await syntaxHighlighter.tokenizeDiffChunk(
    request.lines,
    request.language,
    request.theme,
    request.start ? previous?.state : undefined,
  );
  grammars.delete(request.id);
  grammars.set(request.id, {
    offset: request.start + request.lines.length,
    state: result.grammarState,
  });
  if (grammars.size > 128) {
    const first = grammars.keys().next();
    if (!first.done) grammars.delete(first.value);
  }
  return { type: 'syntax', tokens: request.emit ? result.tokens : [] };
};

const port = self as unknown as {
  onmessage: ((event: MessageEvent<DiffDecorationRequest>) => void) | null;
  postMessage(response: DiffDecorationResponse): void;
};

port.onmessage = ({ data }) => {
  void run(data).then(
    (result) => port.postMessage(result),
    () => port.postMessage({ type: 'error' }),
  );
};
