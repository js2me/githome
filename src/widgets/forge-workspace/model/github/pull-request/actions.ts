import { actionBound, computed, observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import type { GithubMergeMethod } from '@/shared/api/github/workspace/pull-request/api';
import { forgeKey } from '@/shared/lib/forge/keys';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';
import type { GithubReviewModel } from '../review';

class GithubActionScope {
  constructor(readonly review: GithubReviewModel) {}
}

type Scope = NonNullable<GithubReviewModel['scope']>;

export class GithubPullActions extends GithubActionScope {
  @observable accessor busy = false;
  @observable accessor error: string | null = null;
  @observable accessor usernameDraft = '';
  @observable accessor lifecycle: 'merge' | 'close' | 'reopen' | null = null;
  @observable accessor selectedMerge: GithubMergeMethod | null = null;

  readonly reviewers = this.query(
    ({ session, resource }) =>
      forgeKey(
        session,
        'requested-reviewers',
        resource.repositoryId,
        resource.number,
      ),
    ({ github, resource }, signal) =>
      github.getRequestedReviewers(resource, signal),
  );

  readonly permissions = this.query(
    ({ session, resource }) =>
      forgeKey(session, 'repository-permissions', resource.repositoryId),
    ({ github, resource }, signal) =>
      github.getPullPermissions(resource.repositoryId, signal),
  );

  private query<T>(
    queryKey: (scope: Scope) => readonly unknown[],
    queryFn: (scope: Scope, signal: AbortSignal) => Promise<T>,
  ) {
    return createScopedQuery({
      scope: () => this.review.scope,
      disabledKey: ['github-actions', null],
      abortSignal: this.review.parent.unmountSignal,
      queryKey,
      queryFn,
      queryOptions: { retry: false },
    });
  }

  @computed get state() {
    return this.review.parent.pullRequest.data?.state;
  }
  @computed get canRequestReview() {
    return Boolean(
      this.permissions.data?.permissions?.push && this.state === 'open',
    );
  }

  @computed get mergeMethods(): GithubMergeMethod[] {
    const repo = this.permissions.data;
    if (!repo?.permissions?.push) return [];
    return (
      [
        repo.allow_merge_commit !== false && 'merge',
        repo.allow_squash_merge !== false && 'squash',
        repo.allow_rebase_merge !== false && 'rebase',
      ] as const
    ).filter((method): method is GithubMergeMethod => Boolean(method));
  }

  @computed get mergeMethod() {
    const { selectedMerge, mergeMethods } = this;
    return selectedMerge && mergeMethods.includes(selectedMerge)
      ? selectedMerge
      : mergeMethods[0];
  }

  @computed get canMerge() {
    const pull = this.review.parent.pullRequest.data;
    return (
      this.state === 'open' &&
      Boolean(
        pull?.revision &&
          !pull.draft &&
          pull.mergeable !== false &&
          this.mergeMethod,
      )
    );
  }

  @computed get canChangeState() {
    return (
      this.state !== 'merged' &&
      Boolean(this.state) &&
      Boolean(
        this.permissions.data?.permissions?.push ||
          this.review.isOwnPullRequest,
      )
    );
  }

  @actionBound setUsername(value: string) {
    this.usernameDraft = value;
  }
  @actionBound setMergeMethod(method: GithubMergeMethod) {
    this.selectedMerge = method;
  }
  @actionBound setLifecycle(value: typeof this.lifecycle) {
    this.lifecycle = value;
    this.error = null;
  }

  @actionBound reset() {
    this.setLifecycle(null);
    this.usernameDraft = '';
    this.selectedMerge = null;
  }

  @actionBound async requestReviewer(value = this.usernameDraft, add = true) {
    const username = value.trim().replace(/^@/, '');
    if (!this.canRequestReview || !/^[a-z\d][a-z\d-]{0,38}$/i.test(username))
      return;
    const expected = this.review.scope;
    const success = await this.run((scope, signal) =>
      scope.github.setRequestedReviewer(scope.resource, username, add, signal),
    );
    if (success && this.review.scope === expected) {
      this.setUsername('');
      void this.reviewers.refetch();
    }
  }

  @actionBound async confirmLifecycle() {
    const action = this.lifecycle;
    const revision = this.review.revision;
    const method = this.mergeMethod;
    if (
      !action ||
      (action === 'merge'
        ? !this.canMerge || !revision || !method
        : !this.canChangeState)
    )
      return;
    const expected = this.review.scope;
    if (!expected) return;
    const success = await this.run(async ({ github, resource }, signal) => {
      if (action === 'merge' && revision && method) {
        const result = await github.mergePullRequest(
          resource,
          revision.head,
          method,
          signal,
        );
        if (!result.merged)
          throw new Error(
            result.message || new LocalizedError('forge.reviewFailed').message,
          );
      } else
        await github.setPullState(
          resource,
          action === 'close' ? 'closed' : 'open',
          signal,
        );
    });
    if (!success) return;
    const { session, resource } = expected;
    void queryClient.invalidateQueries({
      queryKey: forgeKey(
        session,
        'repositories',
        resource.repositoryId,
        'pull-requests',
      ),
    });
    if (this.review.scope !== expected) return;
    this.setLifecycle(null);
    void this.review.parent.pullRequest.refetch();
  }

  private async run(
    action: (scope: Scope, signal: AbortSignal) => Promise<void>,
  ) {
    const scope = this.review.scope;
    if (!scope || this.busy) return false;
    this.error = null;
    this.busy = true;
    try {
      await action(scope, this.review.parent.unmountSignal);
      return true;
    } catch (error) {
      if (this.review.scope === scope)
        runInAction(() => {
          this.error =
            error instanceof Error
              ? error.message
              : new LocalizedError('forge.reviewFailed').message;
        });
      return false;
    } finally {
      runInAction(() => (this.busy = false));
    }
  }
}
