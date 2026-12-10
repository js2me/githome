import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from 'mobx';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import { getDiffEngine } from '@/shared/lib/diff/engines/preference';
import { parseUnifiedDiff } from '@/shared/lib/diff/parse-unified-diff';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { FileGitDiff } from '../file-git-diff';
import { FileDiffHighlighting } from '../file-git-diff/content/highlighting';
import { getChangePath } from '../file-git-diff/helpers';
import { alignSplitDiffLines } from './align-lines';
import { SplitDiffContext } from './context';
import type { DiffFileSource } from './context-gaps';

interface DiffVersion {
  id: number | null;
  label: string;
}

export interface DiffVersionHistory {
  versions: readonly DiffVersion[];
  currentId: DiffVersion['id'];
  load: (
    id: DiffVersion['id'],
    file: ReviewFileChange,
    signal: AbortSignal,
  ) => Promise<DiffFileSource | undefined>;
}

export class FileDiffComparison {
  readonly context = new SplitDiffContext(
    () => this.parsed,
    () => this.source,
    () => this.file.parent.payload.loadFileContent,
  );
  @observable accessor isOpen = false;
  // Undefined means the diff already displayed by the underlying review.
  @observable private accessor selectedId: DiffVersion['id'] | undefined;
  @observableRef private accessor versionSource: DiffFileSource | undefined;
  @observable private accessor fetching = false;
  @observableRef private accessor fetchError: Error | undefined;
  private request?: AbortController;
  private highlightModel?: FileDiffHighlighting;
  private previousHighlightModel?: FileDiffHighlighting;

  constructor(private readonly file: FileGitDiff) {}

  get highlighting() {
    this.highlightModel ??= this.createHighlighting('new');
    return this.highlightModel;
  }

  get previousHighlighting() {
    this.previousHighlightModel ??= this.createHighlighting('old');
    return this.previousHighlightModel;
  }

  attachHighlighting = (element: HTMLDivElement | null) => {
    if (element) {
      this.highlighting.attach(element);
      this.previousHighlighting.attach(element);
    } else {
      this.highlightModel?.attach(null);
      this.previousHighlightModel?.attach(null);
    }
  };

  private createHighlighting(side: 'old' | 'new') {
    return new FileDiffHighlighting({
      side,
      parsed: () => this.parsed,
      theme: () => this.file.parent.globals.stores.theme.syntaxTheme,
      paths: () => {
        const { old_path, new_path } = this.source?.change ?? this.file.change;
        return side === 'old' ? [old_path, new_path] : [new_path, old_path];
      },
      source: () => {
        const lines = this.context.fileLines(side);
        return lines ? { lines, side } : undefined;
      },
    });
  }

  private get source(): DiffFileSource | undefined {
    if (this.selectedId !== undefined) return this.versionSource;
    const { baseRef, headRef } = this.file.parent.payload;
    return { change: this.file.change, baseRef, headRef };
  }

  private get history() {
    return this.file.parent.payload.diffVersionHistory;
  }

  @computed
  private get versionIndex() {
    const { history, selectedId } = this;
    const id = selectedId === undefined ? history?.currentId : selectedId;
    return history?.versions.findIndex((version) => version.id === id) ?? -1;
  }

  @computed get version() {
    return this.history?.versions[this.versionIndex];
  }

  @computed get hasVersions() {
    return this.versionIndex >= 0 && (this.history?.versions.length ?? 0) > 1;
  }

  @computed get previousVersion() {
    return this.versionIndex < 0
      ? undefined
      : this.history?.versions[this.versionIndex + 1];
  }

  @computed get nextVersion() {
    return this.history?.versions[this.versionIndex - 1];
  }

  @computed get loading() {
    const { content } = this.file;
    return this.selectedId === undefined
      ? content.isLoadingCollapsedExpand || content.isResolvingDiff
      : this.fetching;
  }

  @computed get error() {
    return this.selectedId === undefined
      ? this.file.content.collapsedExpandError
      : this.fetchError?.message;
  }

  @computed get tooLarge() {
    return this.selectedId === undefined
      ? this.file.content.showTooLargeBanner
      : Boolean(
          this.versionSource?.change.too_large &&
            !this.versionSource.change.diff?.trim(),
        );
  }

  @computed get filePath() {
    return this.versionSource
      ? getChangePath(this.versionSource.change)
      : this.file.meta.searchFilePath;
  }

  @computed
  private get parsed() {
    const patch = this.versionSource?.change.diff;
    return this.selectedId === undefined
      ? this.file.content.parsedForComparison
      : patch
        ? parseUnifiedDiff(patch)
        : null;
  }

  @computed
  get hunks() {
    const engine = getDiffEngine();
    return this.parsed?.hunks.map(({ header, lines }) => ({
      header,
      rows: alignSplitDiffLines(lines, engine, this.filePath),
    }));
  }

  @actionBound
  open() {
    this.isOpen = true;
    this.loadCurrentPatch();
  }

  @actionBound
  close() {
    this.isOpen = false;
    this.context.reset();
    this.resetVersion();
  }

  @actionBound
  previous() {
    if (this.previousVersion) this.selectVersion(this.previousVersion.id);
  }

  @actionBound
  next() {
    if (this.nextVersion) this.selectVersion(this.nextVersion.id);
  }

  @actionBound
  retry() {
    if (this.selectedId === undefined) this.loadCurrentPatch();
    else this.selectVersion(this.selectedId);
  }

  private loadCurrentPatch() {
    const { content } = this.file;
    if (!content.availableDiff.trim() && !content.isResolvingDiff) {
      void content.expandCollapsedFile(true, { expandInline: false });
    }
  }

  private resetVersion() {
    this.request?.abort();
    this.request = undefined;
    this.selectedId = undefined;
    this.versionSource = undefined;
    this.fetching = false;
    this.fetchError = undefined;
  }

  private selectVersion(id: DiffVersion['id']) {
    this.context.reset();
    this.resetVersion();
    const { history } = this;
    if (!history || id === history.currentId) {
      this.loadCurrentPatch();
      return;
    }

    this.selectedId = id;
    this.fetching = true;
    this.request = new AbortController();
    const { signal } = this.request;
    void history.load(id, this.file.change, signal).then(
      (source) =>
        runInAction(() => {
          if (signal.aborted) return;
          this.fetching = false;
          this.versionSource = source;
        }),
      (error: unknown) =>
        runInAction(() => {
          if (signal.aborted) return;
          this.fetching = false;
          this.fetchError =
            error instanceof Error
              ? error
              : new LocalizedError('diff.couldNotLoadDiff2');
        }),
    );
  }
}
