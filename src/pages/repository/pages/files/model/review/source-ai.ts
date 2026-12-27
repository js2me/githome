import { actionBound, computed, observable, reaction } from '@xmob/core';
import { t } from '@/shared/lib/i18n';
import { AiDiscussionThread } from '@/shared/ui/git-diff/ai/model/thread';
import type { FilesPageVM } from '../vm';
import {
  fileLineSnapshot,
  resolveSourceAiRevision,
  type SourceAiFile,
} from './source-ai-target';

export class FileSourceAi {
  readonly threads = observable.map<
    number,
    { thread: AiDiscussionThread; submit: () => void }
  >(undefined, { deep: false });
  @observable accessor activeLine: number | undefined;

  constructor(private readonly page: FilesPageVM) {
    const { unmountSignal } = page;
    reaction(() => this.file, this.reset, { signal: unmountSignal });
    unmountSignal.addEventListener('abort', this.reset, { once: true });
  }

  @computed
  private get file(): SourceAiFile | undefined {
    const {
      source,
      sourceConnection,
      projectPath,
      selectedFilePath,
      ref,
      branchRef,
      fileContent,
    } = this.page;
    if (
      !source ||
      !sourceConnection ||
      !projectPath ||
      !selectedFilePath ||
      !ref ||
      fileContent === null
    )
      return undefined;
    return {
      source,
      connection: sourceConnection,
      repository: projectPath,
      path: selectedFilePath,
      ref,
      branch: branchRef,
      content: fileContent,
    };
  }

  @computed
  get available() {
    return Boolean(globalThis.window?.githomeAi && this.file);
  }

  @actionBound
  toggle(line: number, text: string) {
    if (this.activeLine === line) {
      this.close();
      return;
    }
    const { file } = this;
    const api = globalThis.window?.githomeAi;
    if (!file || !api) return;

    if (!this.threads.has(line)) {
      const key = String(line);
      const snapshot = {
        revision: file.ref,
        oldPath: file.path,
        newPath: file.path,
        anchor: {
          startKey: key,
          endKey: key,
          start: key,
          end: key,
          snippet: '',
        },
        diff: '',
      };
      const thread = new AiDiscussionThread(
        {
          id: key,
          original: snapshot,
          latest: snapshot,
          history: { messages: [] },
          updatedAt: 0,
        },
        api,
        () => {},
        t('files.aiSuggestedQuestion'),
      );
      let pinnedRevision: string | undefined;

      this.threads.set(line, {
        thread,
        submit: () => {
          void thread.submit(
            async (signal) => {
              const revision =
                pinnedRevision ?? (await resolveSourceAiRevision(file, signal));
              signal.throwIfAborted();
              const url = revision && this.page.fileUrl(line, revision);
              const target =
                revision &&
                url &&
                fileLineSnapshot(file, line, text, revision, url);
              if (!target)
                throw new Error(
                  'Could not match the displayed file to a commit',
                );
              pinnedRevision = revision;
              return target;
            },
            { task: 'discuss' },
          );
        },
      });
    }
    this.activeLine = line;
  }

  @actionBound
  close() {
    this.activeLine = undefined;
  }

  @actionBound
  private reset() {
    this.close();
    for (const { thread } of this.threads.values()) thread.dispose();
    this.threads.clear();
  }
}
