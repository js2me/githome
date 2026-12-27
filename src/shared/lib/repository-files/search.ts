import { computed, observable, reaction, runInAction } from '@xmob/core';
import { t } from '@/shared/lib/i18n';
import type { RepositoryPathMatch } from './contracts';
import { cachedRepositoryFolders } from './folder-cache';
import { createFilesQuery, type FilesQueryOptions } from './queries';

export type RepositorySearchScope = 'files' | 'content';

export type RepositorySearchResult = {
  path: string;
  title: string;
  snippet?: string;
  line?: number;
};

export type RepositorySearchOptions = FilesQueryOptions & {
  term: () => string;
  mode: () => RepositorySearchScope | null;
  ref: (mode: RepositorySearchScope) => string | null | undefined;
};

export const isRepositorySearchScope = (
  scope: string,
): scope is RepositorySearchScope => scope === 'files' || scope === 'content';

export function repositoryMatchTarget(
  result: RepositorySearchResult,
  term: string,
) {
  return result.snippet === undefined
    ? undefined
    : { query: term.trim(), startLine: result.line ?? 1 };
}

const pathResult = ({
  path,
  basename,
}: RepositoryPathMatch): RepositorySearchResult => ({
  path,
  title: basename || path.split('/').at(-1) || path,
});

export class RepositorySearch {
  @observable private accessor settledTerm = '';

  private readonly query;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly options: RepositorySearchOptions) {
    this.query = createFilesQuery(
      options,
      'palette-search',
      () => {
        const { mode } = options;
        const scope = mode();
        const term = this.term;
        if (!scope || term.length < 2 || term !== this.settledTerm) return null;
        const ref = options.ref(scope)?.trim();
        return ref ? ([ref, scope, term] as const) : null;
      },
      async (source, [ref, scope, term], signal) => {
        const candidates =
          scope === 'files'
            ? (await source.searchPaths(ref, term, signal)).map(pathResult)
            : (await source.searchContents(ref, term, signal)).map((match) => ({
                ...pathResult(match),
                snippet: match.data ?? '',
                line: match.startline,
              }));
        const results: RepositorySearchResult[] = [];
        const seen = new Set<string>();
        for (const match of candidates) {
          const key = JSON.stringify([match.path, match.line, match.snippet]);
          if (seen.has(key)) continue;
          seen.add(key);
          results.push(match);
          if (results.length === 50) break;
        }
        return results;
      },
      { staleTime: 30_000, retry: false },
    );
    reaction(
      () => this.term,
      (term) => {
        clearTimeout(this.timer);
        if (term.length < 2) {
          this.settledTerm = '';
          return;
        }
        this.timer = setTimeout(() => {
          runInAction(() => {
            this.settledTerm = term;
          });
        }, 250);
      },
      { signal: options.abortSignal },
    );
    options.abortSignal.addEventListener(
      'abort',
      () => clearTimeout(this.timer),
      { once: true },
    );
  }

  @computed
  get term() {
    return this.options.mode() ? this.options.term().trim() : '';
  }

  @computed
  private get localFiles(): RepositorySearchResult[] {
    const source = this.options.source();
    if (this.options.mode() !== 'files' || this.term.length < 2 || !source)
      return [];
    const ref = this.options.ref('files')?.trim();
    if (!ref) return [];
    const term = this.term.toLowerCase();
    const results: RepositorySearchResult[] = [];
    for (const [, items] of cachedRepositoryFolders(source, ref)) {
      for (const { path, name, type } of items ?? []) {
        if (type === 'blob' && path.toLowerCase().includes(term)) {
          results.push({ path, title: name });
          if (results.length === 50) return results;
        }
      }
    }
    return results;
  }

  @computed
  get results() {
    const remote =
      this.term.length >= 2 && this.term === this.settledTerm
        ? (this.query.data ?? [])
        : [];
    if (this.options.mode() !== 'files') return remote;
    const files = new Map(this.localFiles.map((file) => [file.path, file]));
    for (const file of remote) {
      if (files.size >= 50) break;
      if (!files.has(file.path)) files.set(file.path, file);
    }
    return [...files.values()];
  }

  @computed
  get loading() {
    if (this.term.length < 2) return false;
    const mode = this.options.mode();
    return Boolean(
      mode &&
        (!this.options.ref(mode) ||
          this.term !== this.settledTerm ||
          this.query.isFetching),
    );
  }

  @computed
  get error() {
    const error = this.query.error;
    if (!error || (this.options.mode() === 'files' && this.results.length > 0))
      return null;
    const mode = this.options.mode();
    if (
      !this.options.source()?.contentSearchUsesDefaultBranch &&
      /\b(?:403|404)\b/.test(error.message)
    ) {
      return t(
        mode === 'files'
          ? 'files.fileSearchIsUnavailableOnThisGitlab'
          : 'files.contentSearchIsUnavailableOnThisGitlab',
      );
    }
    return error.message;
  }

  @computed
  get hint() {
    if (this.term.length === 1) return t('files.enterAtLeast2Characters');
    if (
      this.options.mode() === 'content' &&
      this.options.source()?.contentSearchUsesDefaultBranch
    ) {
      return t('forge.defaultBranchContentSearch');
    }
    return null;
  }
}
