import {
  actionBound,
  observable,
  observableRef,
  observableShallow,
  runInAction,
} from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { gitlabRestResourceKey } from '@/shared/api/gitlab/queries/core/keys';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type {
  RepositoryBranch,
  RepositoryCommit,
} from '@/shared/lib/repository-files/contracts';
import type { FilesPageVM } from '../vm';
import { decodeContent, type EditMode } from './edit';
import { CommitQueue, readEdits } from './queue';
import {
  type Attribution,
  type Comparison,
  RemoteRepository,
  type Snapshot,
} from './repository';

export type RemoteMode =
  | 'queue'
  | EditMode
  | 'branches'
  | 'newBranch'
  | 'protect'
  | 'unprotect'
  | 'removeBranch'
  | 'removeMerged'
  | 'compare'
  | 'history'
  | 'blame'
  | 'download'
  | 'archive';
export const fileModes = [
  'edit',
  'move',
  'replace',
  'chmod',
  'delete',
] as const;
export const readModes = ['history', 'blame', 'download'] as const;
function isEditMode(mode: RemoteMode): mode is EditMode {
  return (
    mode === 'create' ||
    mode === 'upload' ||
    mode === 'directory' ||
    fileModes.some((item) => item === mode)
  );
}

function saveDownload(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export class RepositoryOperations {
  @observable accessor mode: RemoteMode | null = null;
  @observable accessor busy = false;
  @observable accessor writing = false;
  @observableRef accessor error: unknown;
  @observableRef accessor target: RepositoryBranch | undefined;
  @observableRef accessor snapshot: Snapshot | undefined;
  @observableRef accessor comparison: Comparison | undefined;
  @observableRef accessor blame: Attribution[] | undefined;
  @observableRef accessor history: RepositoryCommit[] = [];
  @observable accessor hasMore = false;
  @observableShallow private accessor queues = new Map<string, CommitQueue>();
  private queueKey(branch = this.files.branchRef) {
    return JSON.stringify([this.files.source?.key, branch]);
  }
  get queue() {
    if (this.files.commitsModel.selectedCommitSha) return undefined;
    return this.queues.get(this.queueKey());
  }
  hasChanges(branch: string) {
    return Boolean(this.queues.get(this.queueKey(branch))?.actions.length);
  }
  get hasQueuedBranches() {
    return this.files.branchOptions.some((item) => this.hasChanges(item.name));
  }
  private page = 0;
  private controller?: AbortController;
  constructor(private readonly files: FilesPageVM) {}
  get canProtect() {
    const permissions = this.files.project?.permissions;
    return (
      Math.max(
        permissions?.project_access?.access_level ?? 0,
        permissions?.group_access?.access_level ?? 0,
      ) >= 40
    );
  }
  get canWrite() {
    return (
      !this.files.commitsModel.selectedCommitSha &&
      !!this.files.branchRef &&
      this.files.branchOptions.some(
        (item) => item.name === this.files.branchRef,
      )
    );
  }

  @actionBound
  reset() {
    this.controller?.abort();
    this.mode = null;
    this.busy = false;
    this.writing = false;
    this.error = undefined;
    this.snapshot = undefined;
    this.comparison = undefined;
    this.blame = undefined;
    this.history = [];
    this.hasMore = false;
    this.page = 0;
    this.target = undefined;
  }
  @actionBound
  close() {
    if (!this.writing) this.reset();
  }
  @actionBound
  open(mode: RemoteMode, target?: RepositoryBranch) {
    if (this.writing || !this.files.connection) return;
    this.reset();
    this.target = target;
    this.mode = mode;
    this.controller = new AbortController();
    const path = this.files.selectedFilePath;
    const ref = this.files.ref;
    if (mode === 'branches') void this.files.branchesQuery.refetch();
    if (!ref) return;
    if (mode === 'history') void this.loadMore();
    else if (mode === 'archive' || (mode === 'download' && path)) {
      void this.run(async (api) => {
        const data = await api.download(mode === 'archive' ? null : path, ref);
        api.signal.throwIfAborted();
        saveDownload(
          data,
          mode === 'archive'
            ? `${this.files.projectPath.split('/').pop()}-${ref.replaceAll('/', '-')}.zip`
            : (this.files.selectedFileName ?? 'file'),
        );
        this.close();
      });
    } else if (path && mode === 'blame') {
      void this.run(async (api) => {
        const data = await api.blame(path, ref);
        api.signal.throwIfAborted();
        runInAction(() => {
          this.blame = data;
        });
      });
    } else if (path && fileModes.some((action) => mode === action)) {
      void this.run(async (api) => {
        const data = await api.snapshot(path, ref);
        api.signal.throwIfAborted();
        if (!data.last_commit_id)
          throw new LocalizedError('files.couldNotLoadTheFileContents');
        if (mode === 'edit' && decodeContent(data.content) === null)
          throw new LocalizedError('files.binary');
        runInAction(() => {
          this.snapshot = data;
        });
      });
    }
  }
  @actionBound
  loadMore() {
    const path = this.files.selectedFilePath;
    const ref = this.files.ref;
    if (!path || !ref) return;
    return this.run(async (api) => {
      const data = await api.history(path, ref, this.page + 1);
      api.signal.throwIfAborted();
      runInAction(() => {
        this.history = [...this.history, ...data.items];
        this.hasMore = data.hasNextPage;
        this.page = data.page;
      });
    });
  }
  @actionBound
  compare(from: string, to: string, straight: boolean) {
    if (this.busy) return;
    this.comparison = undefined;
    return this.run(async (api) => {
      const result = await api.compare(from.trim(), to.trim(), straight);
      api.signal.throwIfAborted();
      runInAction(() => {
        this.comparison = result;
      });
    });
  }
  @actionBound
  private async run(
    task: (api: RemoteRepository) => Promise<void>,
    write = false,
  ) {
    const { connection, projectId } = this.files;
    const signal = this.controller?.signal;
    if (this.busy || !connection || !projectId || !signal || signal.aborted)
      return;
    this.busy = true;
    this.writing = write;
    this.error = undefined;
    try {
      await task(new RemoteRepository(connection, projectId, signal));
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error = error;
        });
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.busy = false;
          this.writing = false;
        });
    }
  }
  @actionBound
  stage(data: FormData) {
    const mode = this.mode;
    if (!mode || !isEditMode(mode)) return;
    const key = this.queueKey();
    const queue = this.queue ?? new CommitQueue(this.files.branchRef);
    return this.run(async (api) => {
      const edits = await readEdits(
        mode,
        data,
        this.files.selectedFilePath ?? '',
        this.snapshot,
        api.signal,
      );
      api.signal.throwIfAborted();
      runInAction(() => {
        queue.add(edits, data);
        this.queues.set(key, queue);
        this.writing = false;
        this.open('queue');
      });
    }, true);
  }
  private async commitFile(
    api: RemoteRepository,
    mode: EditMode | 'queue',
    data: FormData,
  ) {
    const { ref, selectedFilePath, branchRef } = this.files;
    if (ref && !this.canWrite)
      throw new LocalizedError('files.couldNotLoadBranches');
    if (mode === 'queue') {
      const queue = this.queue;
      if (!queue) throw new LocalizedError('common.couldNotCompleteTheAction');
      return queue.submit(api, data);
    }
    const edits = await readEdits(
      mode,
      data,
      selectedFilePath ?? '',
      this.snapshot,
      api.signal,
    );
    api.signal.throwIfAborted();
    const immediate = new CommitQueue(branchRef);
    immediate.add(edits, data);
    return immediate.submit(api, data);
  }
  private get currentBranchMerged() {
    return this.files.branchOptions.some(
      (item) =>
        item.name === this.files.branchRef && item.merged && !item.protected,
    );
  }
  private async removeBranch(api: RemoteRepository, allMerged: boolean) {
    const { branchRef, defaultBranch } = this.files;
    if (allMerged) {
      if (this.hasQueuedBranches)
        throw new LocalizedError('files.queuedWarning');
      await api.deleteMerged();
      return this.currentBranchMerged ? defaultBranch : branchRef;
    }
    const target = this.target;
    if (!target) throw new LocalizedError('files.couldNotLoadBranches');
    if (this.hasChanges(target.name))
      throw new LocalizedError('files.queuedWarning');
    await api.deleteBranch(target, defaultBranch);
    return target.name === branchRef ? defaultBranch : branchRef;
  }
  @actionBound
  submit(data: FormData) {
    const mode = this.mode;
    const { source, branchRef, selectedFilePath } = this.files;
    if (!mode || !source) return;
    const field = (key: string) => String(data.get(key) ?? '').trim();
    return this.run(async (api) => {
      let nextBranch = branchRef;
      let nextPath = selectedFilePath;
      if (mode === 'newBranch') {
        nextBranch = (await api.createBranch(field('branch'), field('ref')))
          .name;
      } else if (mode === 'protect' || mode === 'unprotect') {
        if (
          !this.canProtect ||
          !this.target ||
          field('confirm') !== this.target.name
        )
          return;
        await api.setProtection(this.target.name, mode === 'protect');
      } else if (mode === 'removeBranch' || mode === 'removeMerged') {
        const name =
          mode === 'removeMerged' ? this.files.projectPath : this.target?.name;
        if (!name || field('confirm') !== name) return;
        nextBranch = await this.removeBranch(api, mode === 'removeMerged');
      } else if (mode === 'queue' || isEditMode(mode)) {
        ({ nextBranch, nextPath } = await this.commitFile(api, mode, data));
      } else return;
      const prefix = ['repository-files', ...source.key];
      void queryClient.invalidateQueries({
        queryKey: gitlabRestResourceKey(api.connection, `${api.path}/branches`),
      });
      await queryClient.cancelQueries({ queryKey: prefix });
      void queryClient.invalidateQueries({ queryKey: prefix });
      api.signal.throwIfAborted();
      runInAction(() => {
        this.reset();
        if (nextBranch && (nextBranch !== branchRef || mode === 'newBranch'))
          this.files.selectBranch(nextBranch);
        if (!nextPath) this.files.treeModel.clearSelectedFile();
        else if (nextPath !== selectedFilePath) this.files.openFile(nextPath);
      });
    }, true);
  }
}
