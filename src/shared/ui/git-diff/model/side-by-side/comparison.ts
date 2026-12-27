import { computed } from '@xmob/core';
import { getDiffEngine } from '@/shared/lib/diff/engines/preference';
import type { FileGitDiff } from '../file-git-diff';
import { FileDiffHighlighting } from '../file-git-diff/content/highlighting';
import { alignSplitDiffLines } from './align-lines';
import { SplitDiffContext } from './context';
import { indexSplitReviewRows } from './review-rows';

export class FileDiffComparison {
  readonly context = new SplitDiffContext(
    () => this.parsed,
    () => this.source,
    () => this.file.parent.payload.loadFileContent,
  );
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
        const { old_path, new_path } = this.file.change;
        return side === 'old' ? [old_path, new_path] : [new_path, old_path];
      },
      source: () => {
        const lines = this.context.fileLines(side);
        return lines ? { lines, side } : undefined;
      },
    });
  }

  private get source() {
    const { baseRef, headRef } = this.file.parent.payload;
    return { change: this.file.change, baseRef, headRef };
  }

  private get parsed() {
    return this.file.content.parsed;
  }

  @computed get reviewRows() {
    return indexSplitReviewRows(this.file.rows.baseVirtualRows);
  }

  @computed
  get hunks() {
    const engine = getDiffEngine();
    return this.parsed?.hunks.map(({ header, lines }) => ({
      header,
      rows: alignSplitDiffLines(lines, engine, this.file.meta.searchFilePath),
    }));
  }

  reset() {
    this.context.reset();
  }
}
