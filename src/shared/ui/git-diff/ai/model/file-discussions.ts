import { actionBound, computed } from 'mobx';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import type { FileGitDiff } from '../../model/file-git-diff';
import type { AiAnchor } from './context';

const formatLine = ({ newLine, oldLine }: DiffDisplayLine) =>
  newLine !== null ? `+${newLine}` : `−${oldLine}`;

export class FileAiDiscussions {
  constructor(private readonly file: FileGitDiff) {}

  private get review() {
    return this.file.parent.aiDiscussions;
  }

  @computed private get placement() {
    const location = this.review.placement;
    return location?.file === this.file ? location : undefined;
  }

  @computed get fileThread() {
    const location = this.placement;
    return location && !location.anchor ? this.review.activeThread : undefined;
  }

  @computed get isFileThreadBusy() {
    return this.review.busyFileThreads.has(this.file.fileKey);
  }

  @computed get lineAnchor() {
    return this.placement?.anchor;
  }

  @computed get lineThread() {
    return this.lineAnchor ? this.review.activeThread : undefined;
  }

  @computed private get lineThreads() {
    return this.review.lineThreadsByFile.get(this.file.fileKey);
  }

  getLineThread(lineKey: string) {
    return this.lineThreads?.get(lineKey);
  }

  @actionBound toggleFile() {
    this.review.toggle(this.file.change);
  }

  @actionBound toggleLine(lineKey: string) {
    const existing =
      this.lineAnchor?.endKey === lineKey
        ? this.lineThread
        : this.getLineThread(lineKey);
    if (existing) {
      this.review.toggleThread(existing);
      return;
    }

    const { lineSelection, selectedKeys } = this.file.selection;
    const selected =
      lineSelection && selectedKeys.has(lineKey) ? lineSelection : undefined;
    const anchor = this.anchor(
      selected?.startKey ?? lineKey,
      selected?.endKey ?? lineKey,
    );
    if (anchor) this.review.toggle(this.file.change, anchor);
  }

  @actionBound closeLine() {
    this.review.close();
  }

  private anchor(startKey: string, endKey: string): AiAnchor | undefined {
    const rows = this.file.rows.baseVirtualRows;
    const startIndex = rows.findIndex(
      (row) => row.type === 'line' && row.lineKey === startKey,
    );
    const endIndex = rows.findIndex(
      (row) => row.type === 'line' && row.lineKey === endKey,
    );
    if (startIndex < 0 || endIndex < startIndex) return;
    const start = rows[startIndex];
    const end = rows[endIndex];
    if (start.type !== 'line' || end.type !== 'line') return;
    return {
      startKey,
      endKey,
      start: formatLine(start.line),
      end: formatLine(end.line),
      snippet: rows
        .slice(startIndex, endIndex + 1)
        .flatMap((row) =>
          row.type === 'line'
            ? [`${formatLine(row.line)} ${row.prefix}${row.line.text}`]
            : row.type === 'hunk'
              ? [row.header]
              : [],
        )
        .join('\n'),
    };
  }
}
