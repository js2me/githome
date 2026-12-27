import { actionBound, computed, observable, runInAction } from '@xmob/core';
import type { GithubWorkflowRun } from '@/shared/api/github/workspace/ci/api';
import { forgeKey } from '@/shared/lib/forge/keys';
import { createForgeList } from '@/shared/lib/forge/queries';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { githubCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import type { GithubReviewModel } from '../review';

class CiScope {
  constructor(readonly review: GithubReviewModel) {}
}

export class GithubChecks extends CiScope {
  @observable accessor runId: number | null = null;
  @observable accessor busy = false;
  @observable accessor error: string | null = null;

  @computed get scope() {
    const { scope, revision } = this.review;
    return scope && revision ? { ...scope, sha: revision.head } : null;
  }

  commitFilesHref(run: GithubWorkflowRun) {
    const { scope } = this;
    if (!scope) return undefined;
    const sha = run.head_sha ?? scope.sha;
    const repository = run.head_repository?.full_name;
    if (!repository && sha === scope.sha)
      return this.review.commitFilesHref(sha);
    return githubCommitFilesHref(
      scope.session.id,
      repository ?? scope.resource.repositoryId,
      sha,
      run.head_branch,
    );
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
    { refetchInterval: 15_000, staleTime: 5_000, retry: false },
  );

  @computed get history() {
    return this.runs.data?.pages.flatMap(({ items }) => items) ?? [];
  }

  @computed get selectedRun() {
    return this.history.find(({ id }) => id === this.runId);
  }

  @computed get jobLogSource() {
    const { scope, selectedRun } = this;
    if (!scope || !selectedRun) return undefined;
    const { session, github, resource } = scope;
    return {
      key: forgeKey(
        session,
        'github-job-log',
        resource.repositoryId,
        selectedRun.id,
        selectedRun.run_attempt ?? 1,
      ),
      load: (jobId: number, signal: AbortSignal) =>
        github.getJobLog(resource.repositoryId, jobId, signal),
    };
  }

  readonly jobs = createForgeList(
    this.review.parent.unmountSignal,
    () =>
      this.scope && this.selectedRun
        ? { ...this.scope, run: this.selectedRun }
        : null,
    ({ session, resource, run }) =>
      forgeKey(
        session,
        'github-jobs',
        resource.repositoryId,
        run.id,
        run.run_attempt ?? 1,
      ),
    ({ github, resource, run }, cursor, signal) =>
      github.listWorkflowJobs(resource.repositoryId, run.id, cursor, signal),
    { refetchInterval: 15_000, staleTime: 5_000, retry: false },
  );

  @actionBound refresh() {
    void this.runs.refetch();
    if (this.selectedRun) void this.jobs.refetch();
    void this.checks.refetch();
  }

  @actionBound reset() {
    this.runId = null;
    this.error = null;
  }

  @actionBound select(run: GithubWorkflowRun) {
    this.runId = run.id;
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
      if (this.scope === scope) this.refresh();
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
