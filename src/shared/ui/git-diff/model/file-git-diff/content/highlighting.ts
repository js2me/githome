import { actionBound, autorun, observable, runInAction } from 'mobx';
import type { WordDiffSegment } from '@/shared/lib/diff/compute-word-diff';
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
} from '@/shared/lib/syntax-highlight/languages/language-from-path';
import type {
  SyntaxTheme,
  SyntaxToken,
} from '@/shared/lib/syntax-highlight/syntax-highlighter';

const CHUNK = 32;
const CACHE_LINES = 2048;
let generation = 0;

interface FileDiffHighlightingInput {
  parsed: () => ParsedFileDiff | null;
  theme: () => SyntaxTheme;
  paths: () => readonly string[];
}

export class FileDiffHighlighting implements DiffDecorationSource {
  private detach?: () => void;
  private root?: HTMLElement;
  private visible = false;
  private generation = 0;
  private parsed?: ParsedFileDiff | null;
  private theme?: SyntaxTheme;
  private language?: SyntaxLanguage | null;
  private positions?: Map<DiffDisplayLine, { hunk: number; index: number }>;
  private hunks?: DiffDisplayLine[][];
  private readonly cursors = new Map<number, number>();
  private readonly requests = new Map<
    DiffDisplayLine,
    DiffDisplayLine | null
  >();
  private readonly syntax = observable.map<
    DiffDisplayLine,
    SyntaxToken[] | null
  >([], { deep: false });
  private readonly words = observable.map<DiffDisplayLine, WordDiffSegment[]>(
    [],
    { deep: false },
  );

  constructor(private readonly input: FileDiffHighlightingInput) {}

  getTokens(line: DiffDisplayLine) {
    return this.syntax.get(line);
  }

  getWords(line: DiffDisplayLine) {
    return this.words.get(line) ?? null;
  }

  private readonly lineRefs = new WeakMap<
    DiffDisplayLine,
    (element: HTMLSpanElement | null) => void
  >();

  lineRef(line: DiffDisplayLine, pairedLine: DiffDisplayLine | null) {
    let ref = this.lineRefs.get(line);
    if (!ref) {
      ref = (element) => {
        if (element) this.request(line, pairedLine);
        else this.requests.delete(line);
      };
      this.lineRefs.set(line, ref);
    }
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
    const setVisible = (visible: boolean) => {
      this.visible = visible;
      if (visible) requestDiffDecoration(this);
      else removeDiffDecoration(this);
    };
    if (typeof IntersectionObserver === 'undefined') setVisible(true);
    else {
      observer = new IntersectionObserver(
        ([entry]) => setVisible(entry.isIntersecting),
        { rootMargin: '240px 0px' },
      );
      observer.observe(this.root);
    }
    const stop = autorun(() => {
      const language =
        this.input.paths().map(getLanguageFromPath).find(Boolean) ?? null;
      this.setContent(this.input.parsed(), this.input.theme(), language);
    });
    this.detach = () => {
      observer?.disconnect();
      stop();
      setVisible(false);
    };
  }

  @actionBound private setContent(
    parsed: ParsedFileDiff | null,
    theme: SyntaxTheme,
    language: SyntaxLanguage | null,
  ) {
    if (
      parsed === this.parsed &&
      theme === this.theme &&
      language === this.language
    )
      return;
    const changed = parsed !== this.parsed;
    this.parsed = parsed;
    this.theme = theme;
    this.language = language;
    this.generation = ++generation;
    this.cursors.clear();
    this.syntax.clear();
    if (changed) {
      this.positions = undefined;
      this.hunks = undefined;
      this.words.clear();
    }
    if (this.visible) requestDiffDecoration(this);
  }

  nextTask(): ReturnType<DiffDecorationSource['nextTask']> {
    if (!this.visible || !this.requests.size) return;
    const gen = this.generation;
    const pairs: {
      line: DiffDisplayLine;
      oldText: string;
      newText: string;
      variant: 'delete' | 'add';
    }[] = [];
    for (const [line, pair] of this.requests) {
      if (!pair || pair.text === line.text || this.words.has(line)) continue;
      if (line.type === 'add')
        pairs.push({
          line,
          oldText: pair.text,
          newText: line.text,
          variant: 'add',
        });
      if (line.type === 'delete')
        pairs.push({
          line,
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
          pairs: pairs.map(({ oldText, newText, variant }) => ({
            oldText,
            newText,
            variant,
          })),
        },
        receive: (result) =>
          runInAction(() => {
            if (!this.root || gen !== this.generation) return;
            for (const [index, { line }] of pairs.entries())
              this.words.set(
                line,
                result.type === 'words' ? (result.words[index] ?? []) : [],
              );
            this.trim(this.words);
          }),
      };

    const language = this.language;
    if (!language || !this.parsed || !this.theme) return;
    if (!this.positions || !this.hunks) {
      const positions = new Map<
        DiffDisplayLine,
        { hunk: number; index: number }
      >();
      const hunks = this.parsed.hunks.map(({ lines }, hunk) => {
        const code = lines.filter(({ type }) => type !== 'no-newline');
        for (const [index, line] of code.entries())
          positions.set(line, { hunk, index });
        return code;
      });
      this.positions = positions;
      this.hunks = hunks;
    }
    for (const line of this.requests.keys()) {
      if (this.syntax.has(line)) continue;
      const position = this.positions.get(line);
      if (!position) continue;
      const { hunk, index } = position;
      const lines = this.hunks[hunk];
      const cursor = this.cursors.get(hunk) ?? 0;
      const start = cursor > index ? 0 : cursor;
      const chunk = lines.slice(start, start + CHUNK);
      const emit = chunk.some((item) => this.requests.has(item));
      return {
        request: {
          type: 'syntax',
          id: `${gen}:${hunk}`,
          start,
          language,
          theme: this.theme,
          lines: chunk.map(({ text }) => text),
          emit,
        },
        receive: (result) =>
          runInAction(() => {
            if (!this.root || gen !== this.generation) return;
            if (result.type !== 'syntax') {
              if (start) this.cursors.delete(hunk);
              else this.syntax.set(line, null);
              return;
            }
            this.cursors.set(hunk, start + chunk.length);
            if (emit)
              for (const [index, item] of chunk.entries())
                this.syntax.set(item, result.tokens[index] ?? null);
            this.trim(this.syntax);
          }),
      };
    }
  }

  private trim<T>(cache: Map<DiffDisplayLine, T>) {
    if (cache.size <= CACHE_LINES) return;
    for (const line of cache.keys()) {
      if (!this.requests.has(line)) cache.delete(line);
      if (cache.size <= CACHE_LINES) return;
    }
  }
}
