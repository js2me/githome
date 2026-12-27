import {
  actionBound,
  autorun,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import type { WordDiffSegment } from '@/shared/lib/diff/compute-word-diff';
import type { DiffEngine } from '@/shared/lib/diff/engines/options';
import { getDiffEngine } from '@/shared/lib/diff/engines/preference';
import type {
  DiffDisplayLine,
  ParsedFileDiff,
} from '@/shared/lib/diff/parse-unified-diff';
import {
  type DiffDecorationSource,
  removeDiffDecoration,
  requestDiffDecoration,
} from '@/shared/lib/syntax-highlight/diff-worker/queue';
import {
  getLanguageFromPath,
  type SyntaxLanguage,
} from '@/shared/lib/syntax-highlight/languages/supported-languages';
import type {
  SyntaxTheme,
  SyntaxToken,
} from '@/shared/lib/syntax-highlight/syntax-highlighter';
import { restoreOldLines } from './restore-old-lines';

const CHUNK = 32;
const PREFIX_LINES = 8 * CHUNK;
const PREFIX_CHARS = 16_384;
const CHECKPOINTS = 32;
const CACHE_LINES = 2048;
let generation = 0;

interface FileSyntaxSource {
  lines: readonly string[];
  side: 'old' | 'new';
}

interface FileDiffHighlightingInput {
  parsed: () => ParsedFileDiff | null;
  theme: () => SyntaxTheme;
  paths: () => readonly string[];
  source?: () => FileSyntaxSource | undefined;
  side?: FileSyntaxSource['side'];
}

type SyntaxLineKey = DiffDisplayLine | number;

interface SyntaxStream {
  id: string;
  lines: readonly string[];
  patchLines?: readonly (DiffDisplayLine | undefined)[];
}

const indexPatchSyntax = (
  parsed: ParsedFileDiff,
  source?: FileSyntaxSource,
  side?: FileSyntaxSource['side'],
) => {
  const positions = new Map<
    DiffDisplayLine,
    { stream: SyntaxStream; index: number }
  >();
  const oldLines =
    !side && source?.side === 'new' && parsed.deletions > 0
      ? restoreOldLines(parsed, source.lines)
      : undefined;
  const removedLines: (DiffDisplayLine | undefined)[] = [];
  const oldStream = oldLines && {
    id: 'old-file',
    lines: oldLines,
    patchLines: removedLines,
  };

  const addSide = (
    id: string,
    lines: DiffDisplayLine[],
    includeContext: boolean,
  ) => {
    const patchLines = includeContext
      ? lines
      : lines.map((line) => (line.newLine === null ? line : undefined));
    const stream = { id, lines: lines.map(({ text }) => text), patchLines };
    for (const [index, line] of patchLines.entries()) {
      if (line) positions.set(line, { stream, index });
    }
  };

  for (const [index, { lines }] of parsed.hunks.entries()) {
    if (side !== 'old') {
      addSide(
        `${index}:new`,
        lines.filter(({ newLine }) => newLine !== null),
        true,
      );
    }
    if (side === 'new') continue;
    if (oldStream) {
      for (const line of lines) {
        if (line.type !== 'delete' || line.oldLine === null) continue;
        const index = line.oldLine - 1;
        removedLines[index] = line;
        positions.set(line, { stream: oldStream, index });
      }
    } else if (
      side === 'old' ||
      lines.some(({ oldLine, newLine }) => oldLine !== null && newLine === null)
    ) {
      // Unified context uses new-side tokens. Split views render both sides.
      addSide(
        `${index}:old`,
        lines.filter(({ oldLine }) => oldLine !== null),
        side === 'old',
      );
    }
  }
  return positions;
};

export class FileDiffHighlighting implements DiffDecorationSource {
  private detach?: () => void;
  private root?: HTMLElement;
  private visible = false;
  private generation = 0;
  private parsed?: ParsedFileDiff | null;
  private theme?: SyntaxTheme;
  private language?: SyntaxLanguage | null;
  @observableRef private accessor source: FileSyntaxSource | undefined;
  private patchPositions?: ReturnType<typeof indexPatchSyntax>;
  private readonly checkpoints = new Map<string, number[]>();
  private readonly requests = new Map<
    DiffDisplayLine,
    DiffDisplayLine | null
  >();
  private readonly syntax = observable.map<SyntaxLineKey, SyntaxToken[] | null>(
    [],
    { deep: false },
  );
  private readonly words = observable.map<
    DiffDisplayLine,
    { pair: DiffDisplayLine; engine: DiffEngine; segments: WordDiffSegment[] }
  >([], { deep: false });

  constructor(private readonly input: FileDiffHighlightingInput) {}

  getTokens(line: DiffDisplayLine) {
    return this.syntax.get(this.syntaxKey(line));
  }

  private syntaxKey(line: DiffDisplayLine): SyntaxLineKey {
    const lineNumber =
      this.source?.side === 'old' ? line.oldLine : line.newLine;
    const index = (lineNumber ?? 0) - 1;
    // Fall back to the patch if the cached revision doesn't match this line.
    return this.source?.lines[index] === line.text ? index : line;
  }

  private requestedSyntaxKeys() {
    return new Set(
      Array.from(this.requests.keys(), (line) => this.syntaxKey(line)),
    );
  }

  private patchPosition(parsed: ParsedFileDiff, line: DiffDisplayLine) {
    this.patchPositions ??= indexPatchSyntax(
      parsed,
      this.source,
      this.input.side,
    );
    return this.patchPositions.get(line);
  }

  getWords(line: DiffDisplayLine, pair: DiffDisplayLine | null) {
    if (!pair) return null;
    const cached = this.words.get(line);
    return cached && cached.pair === pair && cached.engine === getDiffEngine()
      ? cached.segments
      : null;
  }

  private readonly lineRefs = new WeakMap<
    DiffDisplayLine,
    {
      pair: DiffDisplayLine | null;
      ref: (element: HTMLElement | null) => void;
    }
  >();

  lineRef(line: DiffDisplayLine, pair: DiffDisplayLine | null) {
    const previous = this.lineRefs.get(line);
    if (previous?.pair === pair) return previous.ref;

    const ref = (element: HTMLElement | null) => {
      if (element) this.request(line, pair);
      else if (this.requests.get(line) === pair) this.requests.delete(line);
    };
    this.lineRefs.set(line, { pair, ref });
    return ref;
  }

  private request(line: DiffDisplayLine, pairedLine: DiffDisplayLine | null) {
    if (line.type === 'no-newline') return;
    this.requests.set(line, pairedLine);
    if (this.visible) requestDiffDecoration(this);
  }

  distance = () => {
    const rect = this.root?.getBoundingClientRect();
    return rect
      ? Math.max(0, -rect.bottom, rect.top - window.innerHeight)
      : Infinity;
  };

  @actionBound attach(element: HTMLDivElement | null) {
    this.detach?.();
    this.detach = undefined;
    this.root = element?.parentElement ?? undefined;
    if (!this.root) return;
    let observer: IntersectionObserver | undefined;
    let attached = true;
    const setVisible = (visible: boolean) => {
      this.visible = visible;
      if (visible) requestDiffDecoration(this);
      else removeDiffDecoration(this);
    };
    if (typeof IntersectionObserver === 'undefined') setVisible(true);
    else {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries.at(-1);
          if (attached && entry) setVisible(entry.isIntersecting);
        },
        { rootMargin: '240px 0px' },
      );
      observer.observe(this.root);
    }
    const stop = autorun(() => {
      const language =
        this.input.paths().map(getLanguageFromPath).find(Boolean) ?? null;
      // Requeue visible lines on engine changes without resetting syntax state.
      getDiffEngine();
      this.setContent(
        this.input.parsed(),
        this.input.theme(),
        language,
        this.input.source?.(),
      );
      if (this.visible) requestDiffDecoration(this);
    });
    this.detach = () => {
      attached = false;
      observer?.disconnect();
      stop();
      setVisible(false);
    };
  }

  @actionBound private setContent(
    parsed: ParsedFileDiff | null,
    theme: SyntaxTheme,
    language: SyntaxLanguage | null,
    source: FileSyntaxSource | undefined,
  ) {
    if (
      parsed === this.parsed &&
      theme === this.theme &&
      language === this.language &&
      source?.lines === this.source?.lines &&
      source?.side === this.source?.side
    )
      return;
    const changed = parsed !== this.parsed;
    this.parsed = parsed;
    this.theme = theme;
    this.language = language;
    this.source = source;
    this.generation = ++generation;
    this.checkpoints.clear();
    this.syntax.clear();
    this.patchPositions = undefined;
    if (changed) this.words.clear();
  }

  nextTask(): ReturnType<DiffDecorationSource['nextTask']> {
    if (!this.visible || !this.requests.size) return;
    const gen = this.generation;
    const engine = getDiffEngine();
    const pairs: {
      line: DiffDisplayLine;
      pair: DiffDisplayLine;
      oldText: string;
      newText: string;
      variant: 'delete' | 'add';
    }[] = [];
    for (const [line, pair] of this.requests) {
      if (!pair || pair.text === line.text || this.getWords(line, pair))
        continue;
      if (line.type === 'add')
        pairs.push({
          line,
          pair,
          oldText: pair.text,
          newText: line.text,
          variant: 'add',
        });
      if (line.type === 'delete')
        pairs.push({
          line,
          pair,
          oldText: line.text,
          newText: pair.text,
          variant: 'delete',
        });
      if (pairs.length === 8) break;
    }
    if (pairs.length)
      return {
        request: {
          type: 'words',
          engine,
          pairs: pairs.map(({ oldText, newText, variant }) => ({
            oldText,
            newText,
            variant,
          })),
        },
        receive: (result) =>
          runInAction(() => {
            if (
              !this.root ||
              gen !== this.generation ||
              getDiffEngine() !== engine
            )
              return;
            for (const [index, { line, pair }] of pairs.entries()) {
              if (this.requests.get(line) !== pair) continue;
              this.words.set(line, {
                pair,
                engine,
                segments:
                  result.type === 'words' ? (result.words[index] ?? []) : [],
              });
            }
            this.trim(this.words, this.requests);
          }),
      };

    const language = this.language;
    if (!language || !this.parsed || !this.theme) return;
    const fileStream: SyntaxStream = {
      id: 'file',
      lines: this.source?.lines ?? [],
    };
    const requestedKeys = this.requestedSyntaxKeys();
    for (const key of requestedKeys) {
      if (this.syntax.has(key)) continue;
      const position =
        typeof key === 'number'
          ? { stream: fileStream, index: key }
          : this.patchPosition(this.parsed, key);
      if (!position) continue;
      const { stream, index } = position;
      const offsets = this.checkpoints.get(stream.id) ?? [];
      let start = 0;
      for (const offset of offsets) {
        if (offset <= index) start = Math.max(start, offset);
      }
      const { lines, chunkKeys, emit } = this.syntaxChunk(
        stream,
        start,
        requestedKeys,
      );
      return {
        request: {
          type: 'syntax',
          id: `${gen}:${stream.id}`,
          start,
          language,
          theme: this.theme,
          lines,
          emit,
        },
        receive: (result) =>
          runInAction(() => {
            if (!this.root || gen !== this.generation) return;
            if (result.type !== 'syntax') {
              this.checkpoints.delete(stream.id);
              if (result.type === 'missing-state' && start) return;
              this.syntax.set(key, null);
              if (emit) this.storeSyntaxChunk(chunkKeys, []);
              return;
            }
            offsets.push(start + lines.length);
            if (offsets.length > CHECKPOINTS) offsets.shift();
            this.checkpoints.set(stream.id, offsets);
            if (emit) this.storeSyntaxChunk(chunkKeys, result.tokens);
          }),
      };
    }
  }

  private syntaxChunk(
    stream: SyntaxStream,
    start: number,
    requested: ReadonlySet<SyntaxLineKey>,
  ) {
    const chunkKeys: (SyntaxLineKey | undefined)[] = [];
    let emit = false;
    let chars = 0;
    const limit = Math.min(stream.lines.length, start + PREFIX_LINES);
    // Batch hidden context, keeping visible rows in short, interruptible jobs.
    for (let index = start; index < limit; index++) {
      const line = stream.patchLines?.[index];
      const key = !stream.patchLines
        ? index
        : line && this.syntaxKey(line) === line
          ? line
          : undefined;
      if (key !== undefined && requested.has(key)) {
        if (chunkKeys.length >= CHUNK) {
          chunkKeys.length -= chunkKeys.length % CHUNK;
          break;
        }
        emit = true;
      }
      chunkKeys.push(key);
      chars += stream.lines[index].length;
      if (chunkKeys.length % CHUNK === 0 && (emit || chars >= PREFIX_CHARS))
        break;
    }
    const lines = stream.lines.slice(start, start + chunkKeys.length);
    return { lines, chunkKeys, emit };
  }

  private storeSyntaxChunk(
    keys: readonly (SyntaxLineKey | undefined)[],
    tokens: SyntaxToken[][],
  ) {
    for (const [index, key] of keys.entries()) {
      const lineTokens = tokens[index];
      if (key !== undefined && (lineTokens || !this.syntax.has(key))) {
        this.syntax.set(key, lineTokens ?? null);
      }
    }
    if (this.syntax.size > CACHE_LINES) {
      this.trim(this.syntax, this.requestedSyntaxKeys());
    }
  }

  private trim<K, T>(cache: Map<K, T>, keep: { has(key: K): boolean }) {
    if (cache.size <= CACHE_LINES) return;
    for (const line of cache.keys()) {
      if (!keep.has(line)) cache.delete(line);
      if (cache.size <= CACHE_LINES) return;
    }
  }
}
