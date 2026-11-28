import { actionBound, computed, observable, runInAction } from 'mobx';
import type { GithubCiItem } from '@/shared/api/github/workspace/ci/api';
import { forgeKey } from '@/shared/lib/forge/keys';
import { createForgeList } from '@/shared/lib/forge/queries';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';
import type { GithubReviewModel } from '../review';

class CiScope {
  constructor(readonly review: GithubReviewModel) {}
}

export class GithubChecks extends CiScope {
  @observable accessor runId: number | null = null;
  @observable accessor logId: number | null = null;
  @observable accessor busy = false;
  @observable accessor error: string | null = null;

  @computed get scope() {
    const { scope, revision } = this.review;
    return scope && revision ? { ...scope, sha: revision.head } : null;
  }

  readonly checks = createForgeList(
    this.review.parent.unmountSignal,
    () => this.scope,
    ({ session, resource, sha }) =>
      forgeKey(session, 'github-checks', resource.repositoryId, sha),
    ({ github, resource, sha }, cursor, signal) =>
      github.listChecks(resource.repositoryId, sha, cursor, signal),
  );

  readonly runs = createForgeList(
    this.review.parent.unmountSignal,
    () => this.scope,
    ({ session, resource, sha }) =>
      forgeKey(session, 'github-runs', resource.repositoryId, sha),
    ({ github, resource, sha }, cursor, signal) =>
      github.listWorkflowRuns(resource.repositoryId, sha, cursor, signal),
  );

  @computed get selectedRun() {
    return this.runs.data?.pages
      .flatMap(({ items }) => items)
      .find(({ id }) => id === this.runId);
  }

  readonly jobs = createForgeList(
    this.review.parent.unmountSignal,
    () =>
      this.scope && this.selectedRun
        ? { ...this.scope, run: this.selectedRun }
        : null,
    ({ session, resource, run }) =>
      forgeKey(session, 'github-jobs', resource.repositoryId, run.id),
    ({ github, resource, run }, cursor, signal) =>
      github.listWorkflowJobs(resource.repositoryId, run.id, cursor, signal),
  );

  readonly jobLog = createScopedQuery({
    scope: () => {
      const { scope, logId, selectedRun } = this;
      return scope && logId && selectedRun
        ? { ...scope, logId, runId: selectedRun.id }
        : null;
    },
    disabledKey: ['github-job-log', null],
    abortSignal: this.review.parent.unmountSignal,
    queryKey: ({ session, resource, runId, logId }) =>
      forgeKey(session, 'github-job-log', resource.repositoryId, runId, logId),
    queryFn: ({ github, resource, logId }, signal) =>
      github.getJobLog(resource.repositoryId, logId, signal),
    queryOptions: { retry: false },
  });

  @actionBound selectLog(id: number) {
    this.logId = this.logId === id ? null : id;
  }

  @actionBound reset() {
    this.runId = null;
    this.logId = null;
    this.error = null;
  }
  @actionBound select(run: GithubCiItem) {
    this.runId = run.id === this.runId ? null : run.id;
    this.logId = null;
    this.error = null;
  }

  @actionBound async act(action: 'rerun' | 'cancel') {
    const { scope, selectedRun } = this;
    if (
      !scope ||
      !selectedRun ||
      this.busy ||
      !this.review.pullActions.permissions.data?.permissions?.push
    )
      return;
    this.busy = true;
    this.error = null;
    try {
      await scope.github.manageRun(
        scope.resource.repositoryId,
        selectedRun.id,
        action,
        this.review.parent.unmountSignal,
      );
      if (this.scope === scope) {
        void this.runs.refetch();
        void this.jobs.refetch();
        void this.checks.refetch();
      }
    } catch (error) {
      if (this.scope === scope)
        runInAction(
          () =>
            (this.error =
              error instanceof Error
                ? error.message
                : new LocalizedError('forge.reviewFailed').message),
        );
    } finally {
      runInAction(() => (this.busy = false));
    }
  }
}
