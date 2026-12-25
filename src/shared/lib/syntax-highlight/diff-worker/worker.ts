import type { GrammarState } from 'shiki/core';
import { computeWordDiffSegments } from '@/shared/lib/diff/compute-word-diff';
import { computeVSCodeInlineSegments } from '@/shared/lib/diff/engines/vscode-inline';
import { syntaxHighlighter } from '../syntax-highlighter';
import type {
  DiffDecorationRequest,
  DiffDecorationResponse,
  DiffGrammarPreload,
} from './protocol';

// Each stream ID includes the content generation, side and hunk.
const grammars = new Map<string, GrammarState | undefined>();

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
  const previous = `${request.id}:${request.start}`;
  // An evicted grammar needs its prefix replayed, not a fresh grammar mid-hunk.
  if (request.start && !grammars.has(previous))
    return { type: 'missing-state' };
  const result = await syntaxHighlighter.tokenizeDiffChunk(
    request.lines,
    request.language,
    request.theme,
    grammars.get(previous),
    request.emit,
  );
  const next = `${request.id}:${request.start + request.lines.length}`;
  grammars.delete(next);
  grammars.set(next, result.grammarState);
  if (grammars.size > 128) {
    const first = grammars.keys().next();
    if (!first.done) grammars.delete(first.value);
  }
  return { type: 'syntax', tokens: result.tokens };
};

let ready: Promise<unknown> | undefined;

const port = self as unknown as {
  onmessage:
    | ((
        event: MessageEvent<DiffDecorationRequest | DiffGrammarPreload>,
      ) => void)
    | null;
  postMessage(response: DiffDecorationResponse): void;
};

port.onmessage = ({ data }) => {
  if (data.type === 'preload') {
    // Shiki compiles regexes lazily. Warm the grammar without advancing
    // any stream's checkpoint or emitting a response to the task queue.
    ready = syntaxHighlighter
      .tokenizeDiffChunk(
        [data.sample],
        data.language,
        data.theme,
        undefined,
        false,
      )
      .then(
        () => undefined,
        () => undefined,
      );
    return;
  }
  const result =
    ready && data.type === 'syntax' ? ready.then(() => run(data)) : run(data);
  void result.then(
    (result) => port.postMessage(result),
    () => port.postMessage({ type: 'error' }),
  );
};
