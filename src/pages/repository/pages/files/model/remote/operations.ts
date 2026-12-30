import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { blockHistoryWhile, type Transition } from 'mobx-location-history';
import { canCreateMergeRequest } from '@/features/manage-merge-request/model/composer/permissions';
import { repositoryAccess } from '@/shared/api/gitlab/endpoints/repository/commits/access';
import {
  refreshInitialRepository,
  refreshRepository,
} from '@/shared/api/gitlab/queries/repository';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type {
  RepositoryBranch,
  RepositoryCommit,
} from '@/shared/lib/repository-files/contracts';
import type { FilesPageVM } from '../vm';
import { type BlameAction, type BlamePage, blamePage } from './blame/page';
import { type BranchInfo, inspectBranch } from './branch-info/details';
import { BranchBrowser } from './branches';
import type { ComparisonProjects, FileComparison } from './comparison/compare';
import { decodeContent, type EditMode } from './edit';
import { type ArchiveSource, downloadArchive } from './folders/archive';
import { type CommitFilters, rememberFilters } from './history/filters';
import type { LockTarget } from './locks/path-locks';
import { changeLock, type LockReview, reviewLocks } from './locks/review';
import { CommitQueue, readEdits, type StagedText } from './queue';
import { RemoteRepository, type Snapshot } from './repository';
import { snapshotPointer } from './safety/lfs';
import { replaceLfs, verifyLfs } from './safety/lfs-update';
import { type MergedReview, removeMerged, reviewMerged } from './safety/merged';
import {
  applyProtection,
  type ProtectionReview,
  reviewProtection,
} from './safety/protection';
import { fileQueues } from './session';

export type RemoteMode =
  | 'queue'
  | 'editStaged'
  | EditMode
  | 'branches'
  | 'branchDetails'
  | 'newBranch'
  | 'protect'
  | 'unprotect'
  | 'removeBranch'
  | 'removeMerged'
  | 'compare'
  | 'history'
  | 'locks'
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
  @observable accessor requestSource: string | null = null;
  @observable accessor busy = false;
  @observable accessor dirty = false;
  @observable accessor readme = false;
  @observable accessor discarding = false;
  @observable accessor writing = false;
  @observableRef accessor error: unknown;
  @observableRef accessor browser: BranchBrowser | undefined;
  @observableRef accessor target: RepositoryBranch | undefined;
  @observableRef accessor branchDetails: BranchInfo | undefined;
  @observableRef accessor snapshot: Snapshot | undefined;
  @observableRef accessor protection: ProtectionReview | undefined;
  @observableRef accessor merged: MergedReview | undefined;
  @observableRef accessor lockTarget: LockTarget | undefined;
  @observableRef accessor lockReview: LockReview | undefined;
  @observable accessor lockUpdated: LockReview['action'];
  @observable accessor removed = 0;
  @observableRef accessor staged: StagedText | undefined;
  @observableRef accessor comparison: FileComparison | undefined;
  @observableRef accessor archiveSource: ArchiveSource | undefined;
  @observableRef accessor blame: BlamePage | undefined;
  @observableRef accessor history: RepositoryCommit[] = [];
  @observableRef accessor historyFilter: CommitFilters | undefined;
  @observable accessor hasMore = false;
  private readonly queues;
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
    return (
      this.merged?.branches.some((item) => this.hasChanges(item.name)) ?? false
    );
  }
  private page = 0;
  private controller?: AbortController;
  private pendingNavigation?: Transition;
  constructor(private readonly files: FilesPageVM) {
    this.queues = fileQueues(files.globals);
    // The browser history blocker also registers a native beforeunload prompt.
    // Staged changes live in the workspace and are safe across in-app navigation.
    blockHistoryWhile(() => this.dirty || this.writing, {
      history: files.globals.history,
      signal: files.unmountSignal,
      blocker: this.requestNavigation,
    });
  }
  @actionBound
  private requestNavigation(transition: Transition) {
    if (this.writing || this.discarding) return;
    this.pendingNavigation = transition;
    this.discarding = true;
  }
  @actionBound
  discard() {
    if (this.writing || !this.discarding) return;
    const transition = this.pendingNavigation;
    if (!transition && this.mode === 'editStaged') {
      this.open('queue');
      return;
    }
    this.reset();
    // Let the MobX reaction release the blocker before replaying the transition.
    if (transition)
      queueMicrotask(() => {
        if (!this.files.unmountSignal.aborted && !this.mode) transition.retry();
      });
  }
  private get access() {
    const { project, branchOptions } = this.files;
    return project && repositoryAccess(project, branchOptions);
  }
  get writableProject() {
    return !!this.access?.write;
  }
  get canCreateRequest() {
    return this.writableProject && canCreateMergeRequest(this.files.project);
  }
  get currentRequestSource() {
    const { branchRef, defaultBranch, commitsModel } = this.files;
    return this.canCreateRequest &&
      !commitsModel.selectedCommitSha &&
      branchRef &&
      branchRef !== defaultBranch
      ? branchRef
      : null;
  }
  @actionBound
  composeRequest(source: string | null) {
    if (!source || this.canCreateRequest) this.requestSource = source;
  }
  get canProtect() {
    return !!this.access?.protect;
  }
  get staleBranches() {
    const { branchesQuery, branchesStatus } = this.files;
    return (
      !!branchesStatus || branchesQuery.isPaused || branchesQuery.isFetching
    );
  }
  get canWrite() {
    return (
      this.writableProject &&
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
    this.pendingNavigation = undefined;
    this.mode = null;
    this.readme = false;
    this.requestSource = null;
    this.dirty = false;
    this.discarding = false;
    this.busy = false;
    this.writing = false;
    this.error = undefined;
    this.snapshot = undefined;
    this.merged = undefined;
    this.lockTarget = undefined;
    this.lockReview = undefined;
    this.lockUpdated = undefined;
    this.removed = 0;
    this.protection = undefined;
    this.staged = undefined;
    this.comparison = undefined;
    this.archiveSource = undefined;
    this.blame = undefined;
    this.history = [];
    this.historyFilter = undefined;
    this.hasMore = false;
    this.page = 0;
    this.browser = undefined;
    this.target = undefined;
    this.branchDetails = undefined;
  }
  @actionBound
  edited() {
    this.dirty = true;
  }
  @actionBound
  dismiss() {
    if (this.writing) return;
    this.pendingNavigation = undefined;
    if (this.dirty) this.discarding = !this.discarding;
    else this.close();
  }
  @actionBound
  close() {
    if (this.writing) return;
    if (this.mode === 'editStaged') this.open('queue');
    else this.reset();
  }
  @actionBound editStaged(item: StagedText) {
    if (
      this.busy ||
      this.mode !== 'queue' ||
      !this.queue?.actions.includes(item)
    )
      return;
    this.open('editStaged');
    this.staged = item;
  }
  @actionBound changeStaged(dirty: boolean) {
    this.dirty = dirty;
    this.error = undefined;
  }
  @actionBound saveStaged(content: string) {
    if (this.mode !== 'editStaged' || !this.staged || this.discarding) return;
    try {
      const queue = this.queue;
      if (!queue) throw new LocalizedError('files.stagedChanged');
      queue.updateText(this.staged, content);
      this.open('queue');
    } catch (error) {
      this.error = error;
    }
  }
  @actionBound
  open(
    requested: RemoteMode | 'readme',
    target?: RepositoryBranch,
    directory?: string,
    filters?: CommitFilters,
  ) {
    if (this.writing || !this.files.connection) return;
    const browser = this.browser;
    this.reset();
    this.readme = requested === 'readme';
    const mode = requested === 'readme' ? 'create' : requested;
    this.browser =
      mode === 'branches' ? (browser ?? new BranchBrowser()) : browser;
    this.target = target;
    this.mode = mode;
    this.controller = new AbortController();
    const path = this.files.selectedFilePath;
    const ref = this.files.ref;
    if (mode === 'locks') return this.openLocks(directory);
    if (mode === 'branches') void this.files.branchesQuery.refetch();
    if (mode === 'branchDetails') {
      void this.loadBranchDetails();
      return;
    }
    if (mode === 'protect' || mode === 'unprotect' || mode === 'removeMerged') {
      void this.reviewBranches(mode, target);
      return;
    }
    if (!ref) return;
    if (mode === 'history')
      void this.filterHistory(
        filters ?? {
          ref: target?.name ?? ref,
          path: target ? '' : (directory ?? path ?? ''),
        },
      );
    else if (mode === 'archive') {
      this.archiveSource = {
        ref: target?.name ?? ref,
        branch: !!target || !this.files.commitsModel.selectedCommitSha,
        project: this.files.projectPath,
        path: directory,
      };
    } else if (mode === 'download' && path) {
      void this.run(async (api) => {
        const data = await api.download(path, ref);
        api.signal.throwIfAborted();
        saveDownload(data, this.files.selectedFileName ?? 'file');
        this.close();
      });
    } else if (path && mode === 'blame') {
      void this.loadBlame({ type: 'initial' });
    } else if (path && fileModes.some((action) => mode === action)) {
      void this.loadSnapshot(mode, path, ref);
    }
  }
  private loadSnapshot(mode: RemoteMode, path: string, ref: string) {
    return this.run(async (api) => {
      const data = await api.snapshot(path, ref);
      api.signal.throwIfAborted();
      if (!data.last_commit_id)
        throw new LocalizedError('files.couldNotLoadTheFileContents');
      const pointer = snapshotPointer(data);
      const shown = this.files.lfsFile;
      if (shown && (shown.oid !== pointer?.oid || shown.size !== pointer.size))
        throw new LocalizedError('files.lfsChanged');
      if (pointer) {
        if (mode === 'edit' || mode === 'move')
          throw new LocalizedError('files.lfsLocal');
        if (mode === 'replace') {
          if (this.queue?.actions.length)
            throw new LocalizedError('files.lfsQueue');
          await verifyLfs(api, path, data);
          api.signal.throwIfAborted();
        }
      }
      if (mode === 'edit' && decodeContent(data.content) === null)
        throw new LocalizedError('files.binary');
      runInAction(() => {
        this.snapshot = data;
      });
    });
  }
  @actionBound loadBranchDetails() {
    const target = this.target;
    if (this.mode !== 'branchDetails' || !target || this.busy) return;
    this.branchDetails = undefined;
    return this.run(async (api) => {
      const result = await inspectBranch(api, target.name);
      api.signal.throwIfAborted();
      runInAction(() => {
        this.branchDetails = result;
      });
    });
  }
  @actionBound loadBlame(action: BlameAction) {
    if (this.mode !== 'blame' || this.busy) return;
    return this.run(async (api) => {
      const data = await blamePage(api, this.files, action, this.blame);
      api.signal.throwIfAborted();
      runInAction(() => {
        this.blame = data;
      });
    });
  }
  @actionBound saveArchive(data: FormData) {
    const source = this.archiveSource;
    if (this.mode !== 'archive' || !source || this.busy) return;
    return this.run(async (api) => {
      const result = await downloadArchive(api, source, data);
      api.signal.throwIfAborted();
      saveDownload(result.blob, result.name);
      this.close();
    });
  }
  private openLocks(directory?: string) {
    const path = directory ?? this.files.selectedFilePath;
    const { projectPath, defaultBranch, branchRef } = this.files;
    if (!path || !projectPath || !defaultBranch) {
      this.error = new LocalizedError('files.lockChanged');
      return;
    }
    this.lockTarget = {
      project: projectPath,
      path,
      directory: directory !== undefined,
      branch: this.canWrite ? branchRef : null,
      defaultBranch,
    };
    void this.loadLocks();
  }
  @actionBound loadLocks() {
    const target = this.lockTarget;
    if (this.mode !== 'locks' || this.busy || !target) return;
    this.lockReview = undefined;
    this.lockUpdated = undefined;
    return this.run(async (api) => {
      const current = await reviewLocks(api, target);
      api.signal.throwIfAborted();
      runInAction(() => {
        this.lockReview = current;
      });
    });
  }
  @actionBound updateLock(approved: LockReview) {
    if (
      this.mode !== 'locks' ||
      this.busy ||
      !approved.action ||
      this.lockReview !== approved
    )
      return;
    this.lockUpdated = undefined;
    return this.run(async (api) => {
      try {
        const { target } = approved;
        if (
          !this.canWrite ||
          target.branch !== this.files.branchRef ||
          target.path !== this.files.selectedFilePath ||
          target.project !== this.files.projectPath ||
          target.defaultBranch !== this.files.defaultBranch
        )
          throw new LocalizedError('files.lockChanged');
        const result = await changeLock(api, approved);
        api.signal.throwIfAborted();
        runInAction(() => {
          this.lockReview = result;
          this.lockUpdated = approved.action;
        });
      } catch (error) {
        if (!api.signal.aborted)
          runInAction(() => {
            this.lockReview = undefined;
          });
        throw error;
      }
    }, true);
  }
  @actionBound filterHistory(filter: CommitFilters) {
    if (this.mode !== 'history' || this.busy) return;
    this.historyFilter = filter;
    this.history = [];
    this.hasMore = false;
    this.page = 0;
    return this.loadMore();
  }
  @actionBound openHistoryEntry() {
    if (this.historyFilter)
      rememberFilters(this.files.globals, this.historyFilter);
    this.close();
  }
  @actionBound
  loadMore() {
    const filter = this.historyFilter;
    if (!filter || this.mode !== 'history') return;
    return this.run(async (api) => {
      const data = await api.history(filter, this.page + 1);
      api.signal.throwIfAborted();
      runInAction(() => {
        const unique = new Map(
          this.history.map((commit) => [commit.id, commit]),
        );
        const count = unique.size;
        for (const item of data.items) unique.set(item.id, item);
        this.history = [...unique.values()];
        this.hasMore =
          data.hasNextPage && unique.size > count && data.page > this.page;
        this.page = data.page;
      });
    });
  }
  @actionBound
  clearComparison() {
    if (this.mode !== 'compare') return;
    this.controller?.abort();
    this.controller = new AbortController();
    this.busy = false;
    this.comparison = undefined;
    this.error = undefined;
  }
  @actionBound
  compare(
    from: string,
    to: string,
    straight: boolean,
    projects?: ComparisonProjects,
  ) {
    if (this.mode !== 'compare' || this.busy) return;
    this.clearComparison();
    return this.run(async (api) => {
      const result = await api.compare(
        from.trim(),
        to.trim(),
        straight,
        projects,
      );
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
    const tab = this.files.globals.navigation.files.activeItemId;
    if (!mode || !isEditMode(mode) || !tab) return;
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
        this.queues.set(key, tab, api.connection, queue);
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
    if (mode === 'replace' && this.snapshot && snapshotPointer(this.snapshot)) {
      if (this.queue?.actions.length)
        throw new LocalizedError('files.lfsQueue');
      if (!branchRef || !selectedFilePath)
        throw new LocalizedError('files.lfsChanged');
      const saved = await replaceLfs(
        api,
        selectedFilePath,
        branchRef,
        this.snapshot,
        data,
      );
      if (saved) return saved;
      api.signal.throwIfAborted();
      refreshRepository(api.connection, api.projectId);
      runInAction(() => {
        this.snapshot = undefined;
        this.dirty = false;
      });
      throw new LocalizedError('files.lfsVerify');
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
  private reviewBranches(
    mode: 'protect' | 'unprotect' | 'removeMerged',
    target?: RepositoryBranch,
  ) {
    return this.run(async (api) => {
      if (mode === 'removeMerged') {
        const review = await reviewMerged(
          api,
          this.files.projectPath,
          this.files.defaultBranch,
        );
        api.signal.throwIfAborted();
        runInAction(() => {
          this.merged = review;
        });
      } else if (target) {
        const review = await reviewProtection(api, target, mode === 'protect');
        api.signal.throwIfAborted();
        runInAction(() => {
          this.protection = review;
        });
      }
    });
  }
  private async protectBranch(api: RemoteRepository) {
    const change = this.protection?.change;
    if (!this.target || !change) throw new LocalizedError('protection.changed');
    try {
      if (!(await applyProtection(api, this.target, change)))
        throw new LocalizedError('protection.verifyFailed');
    } catch (error) {
      runInAction(() => {
        this.protection = undefined;
      });
      refreshRepository(api.connection, api.projectId);
      throw error;
    }
  }
  private async removeBranch(api: RemoteRepository, allMerged: boolean) {
    const { branchRef, defaultBranch } = this.files;
    if (allMerged) {
      if (!this.merged) throw new LocalizedError('files.cleanupChanged');
      try {
        return await removeMerged(
          api,
          this.merged,
          branchRef,
          (name) => this.hasChanges(name),
          (count) =>
            runInAction(() => {
              this.removed = count;
            }),
        );
      } catch (error) {
        runInAction(() => {
          this.merged = undefined;
        });
        refreshRepository(api.connection, api.projectId);
        throw error;
      }
    }
    const target = this.target;
    if (!target) throw new LocalizedError('files.couldNotLoadBranches');
    if (this.hasChanges(target.name))
      throw new LocalizedError('files.queuedWarning');
    await api.deleteBranch(target, defaultBranch);
    return target.name === branchRef ? defaultBranch : branchRef;
  }
  private checkAccess(mode: RemoteMode) {
    const protection = mode === 'protect' || mode === 'unprotect';
    if (protection ? !this.canProtect : !this.writableProject)
      throw new LocalizedError('files.readOnly');
    if (
      (protection || mode === 'removeBranch' || mode === 'removeMerged') &&
      this.staleBranches
    )
      throw new LocalizedError('files.couldNotLoadBranches');
  }
  @actionBound
  submit(data: FormData) {
    const mode = this.mode;
    const { source, branchRef, selectedFilePath } = this.files;
    if (!mode || !source) return;
    const field = (key: string) => String(data.get(key) ?? '').trim();
    return this.run(async (api) => {
      this.checkAccess(mode);
      let nextBranch = branchRef;
      let nextPath = selectedFilePath;
      if (mode === 'newBranch') {
        nextBranch = (await api.createBranch(field('branch'), field('ref')))
          .name;
      } else if (mode === 'protect' || mode === 'unprotect') {
        if (!this.target || field('confirm') !== this.target.name) return;
        await this.protectBranch(api);
      } else if (mode === 'removeBranch' || mode === 'removeMerged') {
        const name =
          mode === 'removeMerged' ? this.files.projectPath : this.target?.name;
        if (!name || field('confirm') !== name) return;
        nextBranch = await this.removeBranch(api, mode === 'removeMerged');
      } else if (mode === 'queue' || isEditMode(mode)) {
        ({ nextBranch, nextPath } = await this.commitFile(api, mode, data));
      } else return;
      if (!branchRef) refreshInitialRepository(api.connection, api.projectId);
      else refreshRepository(api.connection, api.projectId);
      api.signal.throwIfAborted();
      runInAction(() => {
        this.reset();
        if (nextBranch && (nextBranch !== branchRef || mode === 'newBranch'))
          this.files.selectBranch(nextBranch);
        if (!nextPath) this.files.treeModel.clearSelectedFile();
        else if (nextPath !== selectedFilePath) this.files.openFile(nextPath);
      });
      // Selecting the new branch resets repository dialogs. Open the MR
      // composer only after that transition, with an explicit user opt-in.
      if (
        (mode === 'queue' || isEditMode(mode)) &&
        data.has('openRequest') &&
        branchRef &&
        nextBranch &&
        nextBranch !== branchRef &&
        nextBranch === this.currentRequestSource &&
        !this.files.unmountSignal.aborted &&
        this.files.source === source &&
        this.files.isFileRouteOpen
      )
        this.composeRequest(nextBranch);
    }, true);
  }
}
