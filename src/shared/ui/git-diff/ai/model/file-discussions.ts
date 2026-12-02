import { actionBound, computed, observableRef } from 'mobx';
import { codexEnabledKey } from '@/shared/lib/ai/preferences';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import type { FileGitDiff } from '../../model/file-git-diff';
import {
  type AiAnchor,
  aiReviewKey,
  aiThreadKey,
  serializeAiContext,
} from './context';
import { AiDiscussionThread } from './thread';

const formatLine = ({ newLine, oldLine }: DiffDisplayLine) =>
  newLine !== null ? `+${newLine}` : `−${oldLine}`;

interface OpenThread {
  scope: string;
  thread: AiDiscussionThread;
}

export class FileAiDiscussions {
  private readonly threads = new Map<string, AiDiscussionThread>();
  @observableRef private accessor openFile: OpenThread | undefined;
  @observableRef private accessor openLine: OpenThread | undefined;

  constructor(private readonly file: FileGitDiff) {}

  @computed get available() {
    return Boolean(
      typeof window !== 'undefined' &&
        window.githomeAi &&
        codexEnabledKey.value &&
        this.file.parent.payload.aiReview,
    );
  }

  @computed private get scope() {
    const context = this.file.parent.payload.aiReview;
    return this.available && context ? aiReviewKey(context) : undefined;
  }

  @computed get fileThread() {
    return this.openFile?.scope === this.scope
      ? this.openFile?.thread
      : undefined;
  }

  @computed get lineThread() {
    return this.openLine?.scope === this.scope
      ? this.openLine?.thread
      : undefined;
  }

  @actionBound toggleFile() {
    this.openFile = this.fileThread ? undefined : this.makeThread();
  }

  @actionBound toggleLine(lineKey: string) {
    const { lineSelection, selectedKeys } = this.file.selection;
    const selected =
      lineSelection && selectedKeys.has(lineKey) ? lineSelection : undefined;
    const anchor = this.anchor(
      selected?.startKey ?? lineKey,
      selected?.endKey ?? lineKey,
    );
    if (!anchor) return;
    const current = this.lineThread?.anchor;
    if (
      current?.startKey === anchor.startKey &&
      current?.endKey === anchor.endKey
    ) {
      this.closeLine();
      return;
    }
    this.openLine = this.makeThread(anchor);
  }

  @actionBound closeLine() {
    this.openLine = undefined;
  }

  dispose() {
    for (const thread of this.threads.values()) thread.dispose();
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

  private makeThread(anchor?: AiAnchor): OpenThread | undefined {
    const context = this.file.parent.payload.aiReview;
    const scope = this.scope;
    const api = window.githomeAi;
    if (!context || !scope || !api) return;
    const key = aiThreadKey(context, this.file.change, anchor);
    let thread = this.threads.get(key);
    if (!thread) {
      thread = new AiDiscussionThread(
        key,
        anchor,
        context,
        serializeAiContext(context, this.file.change, anchor),
        api,
      );
      this.threads.set(key, thread);
    }
    return { scope, thread };
  }
}
