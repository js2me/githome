import {
  actionBound,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import { blockHistoryWhile } from 'mobx-location-history';
import { repositoryAccess } from '@/shared/api/gitlab/endpoints/repository/commits/access';
import {
  applyCommit,
  type CommitAction,
  type CommitPlan,
  checkCommit,
  commitTargetKey,
} from '@/shared/api/gitlab/endpoints/repository/commits/apply';
import {
  createBranchFromCommit,
  validNewBranchName,
} from '@/shared/api/gitlab/endpoints/repository/commits/create-branch';
import { createProjectQuery } from '@/shared/api/gitlab/queries/projects';
import {
  createProjectBranchSuggestionsQuery,
  refreshRepository,
} from '@/shared/api/gitlab/queries/repository';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { ProjectResourcePageVM } from '../vm';

type Operation = CommitAction | 'branch';
export class CommitActions {
  @observable accessor action: Operation | undefined;
  @observable accessor branch = '';
  @observable accessor message = '';
  @observable accessor busy = false;
  @observable accessor writing = false;
  @observableRef accessor plan: CommitPlan | undefined;
  @observableRef accessor error: unknown;
  @observableRef accessor saved:
    | { id: string; branch: string; kind: 'commit' | 'branch' }
    | undefined;
  private controller?: AbortController;
  readonly branches;
  readonly access;
  constructor(private readonly page: ProjectResourcePageVM) {
    // Directory metadata can be cached for an hour, during which the project
    // might be archived. Reuse the project query but refresh it on this route.
    this.access = createProjectQuery({
      globals: page.globals,
      abortSignal: page.unmountSignal,
      params: () =>
        page.target?.resource === 'commit' &&
        !!page.projectId && { projectId: page.projectId },
      queryOptions: { retry: false, refetchOnMount: 'always' },
    });
    this.branches = createProjectBranchSuggestionsQuery({
      globals: page.globals,
      abortSignal: page.unmountSignal,
      params: () =>
        this.action &&
        this.action !== 'branch' &&
        page.commitInfo.target && {
          projectId: page.commitInfo.target.projectId,
          search: '',
        },
      queryOptions: { retry: false },
    });
    blockHistoryWhile(() => this.writing, {
      history: page.globals.history,
      signal: page.unmountSignal,
      blocker: () => {},
    });
    reaction(
      () => page.commitInfo.target && commitTargetKey(page.commitInfo.target),
      () => {
        this.reset();
        this.saved = undefined;
      },
      { signal: page.unmountSignal },
    );
  }
  @computed get canCreateBranch() {
    const { commitInfo } = this.page;
    const project = this.access.data;
    return !!(
      commitInfo.target &&
      !this.access.isFetching &&
      !this.access.error &&
      project &&
      project.id === commitInfo.target.projectId &&
      repositoryAccess(project, []).write
    );
  }
  @computed get available() {
    return (
      this.canCreateBranch && (this.page.commit?.parent_ids?.length ?? 0) <= 1
    );
  }
  get invalidBranch() {
    return (
      this.action === 'branch' &&
      !!this.branch &&
      !validNewBranchName(this.branch)
    );
  }
  @computed get selected() {
    return this.branches.data?.find(({ name }) => name === this.branch);
  }
  get ready() {
    if (this.action === 'branch')
      return (
        this.canCreateBranch &&
        !!this.branch &&
        !this.busy &&
        isOnline() &&
        !this.invalidBranch
      );
    return (
      !!this.branch &&
      !this.busy &&
      this.available &&
      isOnline() &&
      this.selected?.can_push !== false
    );
  }
  get online() {
    return isOnline();
  }
  @actionBound open(action: Operation) {
    if (
      this.busy ||
      (action === 'branch' ? !this.canCreateBranch : !this.available)
    )
      return;
    this.reset();
    this.action = action;
  }
  @actionBound close() {
    if (!this.writing) this.reset();
  }
  @actionBound private reset() {
    this.controller?.abort();
    this.controller = undefined;
    this.action = undefined;
    this.branch = '';
    this.message = '';
    this.plan = undefined;
    this.error = undefined;
    this.busy = false;
    this.writing = false;
  }
  @actionBound setBranch(branch: string) {
    if (this.busy) return;
    this.branch = branch;
    this.edit();
  }
  @actionBound setMessage(message: string) {
    if (this.busy) return;
    this.message = message;
    this.edit();
  }
  @actionBound edit() {
    if (this.busy) return;
    this.error = undefined;
    this.plan = undefined;
  }
  @actionBound async submit(confirmed?: CommitPlan) {
    const target = this.page.commitInfo.target;
    if (!this.ready || !this.action || !target || this.plan !== confirmed)
      return;
    const controller = new AbortController();
    this.controller = controller;
    const signal = AbortSignal.any([
      this.page.unmountSignal,
      controller.signal,
    ]);
    const { action, branch, message } = this;
    this.busy = true;
    this.writing = !!confirmed || action === 'branch';
    this.error = undefined;
    try {
      if (action === 'branch') {
        await createBranchFromCommit(target, branch, signal);
        if (!signal.aborted)
          runInAction(() => {
            this.saved = { kind: 'branch', id: target.sha, branch };
            this.reset();
          });
        return;
      }
      if (!confirmed) {
        const plan = await checkCommit(
          target,
          { action, branch, message },
          signal,
        );
        if (!signal.aborted)
          runInAction(() => {
            this.plan = plan;
          });
        return;
      }
      if (
        confirmed.intent.action !== action ||
        confirmed.intent.branch !== branch ||
        confirmed.intent.message !== message
      )
        throw new LocalizedError('commits.changed');
      const id = await applyCommit(target, confirmed, signal);
      if (!signal.aborted)
        runInAction(() => {
          this.saved = { kind: 'commit', id, branch };
          this.reset();
        });
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error = error;
          this.plan = undefined;
        });
    } finally {
      if (confirmed || action === 'branch')
        refreshRepository(target.connection, target.projectId);
      if (this.controller === controller)
        runInAction(() => {
          this.busy = false;
          this.writing = false;
          this.controller = undefined;
        });
    }
  }
}
