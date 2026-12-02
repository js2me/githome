import { actionBound, computed, observable, runInAction } from 'mobx';
import { queryClient } from 'mobx-tanstack-query/preset';
import type { Comment } from '@/shared/api/bitbucket/comment';
import {
  isBitbucketFullCommitHash,
  isBitbucketShortCommitHash,
} from '@/shared/api/bitbucket/review/commit';
import { bitbucketDiscussions } from '@/shared/api/bitbucket/review/discussions';
import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import { codexEnabledKey } from '@/shared/lib/ai/preferences';
import { forgeKey } from '@/shared/lib/forge/keys';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';
import type { ForgeWorkspaceVM } from '../workspace';

class BitbucketReviewScope {
  constructor(readonly workspace: ForgeWorkspaceVM) {}
}

type Scope = NonNullable<BitbucketReviewModel['scope']>;
const keyFor = ({ session, resource }: Scope, ...parts: string[]) =>
  forgeKey(
    session,
    'repositories',
    resource.repositoryId,
    'pull-requests',
    resource.number,
    ...parts,
  );

export class BitbucketReviewModel extends BitbucketReviewScope {
  @observable accessor pending: string | null = null;
  @observable accessor error: { action: string; message: string } | null = null;

  @computed get scope() {
    const scope = this.workspace.scope;
    const bitbucket = scope?.session.bitbucket;
    const revision = this.workspace.pullRequest.data?.revision;
    return scope && bitbucket && revision
      ? { ...scope, bitbucket, revision }
      : null;
  }

  readonly changes = this.query(
    (scope) => keyFor(scope, 'files', scope.revision.head, scope.revision.base),
    ({ bitbucket, resource, revision }, signal) =>
      bitbucket.listChanges(resource, revision, signal),
  );

  @computed private get aiScope() {
    return typeof window !== 'undefined' &&
      window.githomeAi &&
      codexEnabledKey.value
      ? this.scope
      : null;
  }

  private readonly fullReviewHead = createScopedQuery({
    scope: () => {
      const scope = this.aiScope;
      return scope && isBitbucketShortCommitHash(scope.revision.head)
        ? scope
        : null;
    },
    disabledKey: ['bitbucket-review-head', null],
    abortSignal: this.workspace.unmountSignal,
    queryKey: (scope) =>
      keyFor(
        scope,
        'resolved-head',
        scope.revision.headRepository ?? scope.resource.repositoryId,
        scope.revision.base,
        scope.revision.head,
      ),
    queryFn: ({ bitbucket, resource, revision }, signal) =>
      bitbucket.resolveCommitHash(
        revision.headRepository ?? resource.repositoryId,
        revision.head,
        signal,
      ),
    queryOptions: { retry: false, staleTime: Infinity },
  });

  @computed get aiHeadRevision() {
    const head = this.aiScope?.revision.head;
    if (!head) return undefined;
    return isBitbucketFullCommitHash(head)
      ? head.toLowerCase()
      : this.fullReviewHead.data;
  }

  readonly comments = this.query(
    (scope) => keyFor(scope, 'inline-comments'),
    ({ bitbucket, resource }, signal) =>
      bitbucket.listReviewComments(resource, signal),
  );

  @computed get discussions() {
    return bitbucketDiscussions(this.comments.data ?? []);
  }

  @computed get canComment() {
    return Boolean(
      this.scope && this.workspace.pullRequest.data?.state === 'open',
    );
  }

  private query<T>(
    queryKey: (scope: Scope) => readonly unknown[],
    queryFn: (scope: Scope, signal: AbortSignal) => Promise<T>,
  ) {
    return createScopedQuery({
      scope: () => this.scope,
      disabledKey: ['bitbucket-review', null],
      abortSignal: this.workspace.unmountSignal,
      queryKey,
      queryFn,
      queryOptions: { retry: false },
    });
  }

  loadFileContent = async (path: string, ref: string) => {
    const scope = this.scope;
    if (!scope) throw new LocalizedError('review.fileVersionIsUnavailable');
    const {
      bitbucket,
      resource: { repositoryId },
      revision,
    } = scope;
    const signal = this.workspace.unmountSignal;
    if (ref === 'head') {
      return bitbucket.getSourceText(
        revision.headRepository ?? repositoryId,
        path,
        revision.head,
        signal,
      );
    }
    const base = await queryClient.fetchQuery({
      queryKey: keyFor(scope, 'merge-base', revision.head, revision.base),
      queryFn: ({ signal: querySignal }) =>
        bitbucket.getMergeBase(
          repositoryId,
          revision,
          AbortSignal.any([signal, querySignal]),
        ),
      staleTime: Infinity,
      retry: false,
    });
    return bitbucket.getSourceText(repositoryId, path, base, signal);
  };

  @actionBound reset() {
    this.error = null;
  }

  @actionBound addComment(input: CreateDiffCommentInput) {
    if (!input.body.trim() || !this.canComment) return Promise.resolve(false);
    return this.save('inline', ({ bitbucket, resource }, signal) =>
      bitbucket.addInlineComment(resource, input, signal),
    );
  }

  @actionBound reply(id: string, body: string) {
    if (!body.trim()) return Promise.resolve(false);
    return this.save(id, ({ bitbucket, resource }, signal) =>
      bitbucket.replyToInlineComment(resource, id, body, signal),
    );
  }

  private async save(
    action: string,
    send: (scope: Scope, signal: AbortSignal) => Promise<Comment>,
  ) {
    const scope = this.scope;
    const signal = this.workspace.unmountSignal;
    if (!scope || this.pending) return false;
    this.reset();
    this.pending = action;
    try {
      const comment = await send(scope, signal);
      if (signal.aborted) return false;
      const queryKey = keyFor(scope, 'inline-comments');
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData<Comment[]>(queryKey, (previous) => [
        ...(previous ?? []).filter(({ id }) => id !== comment.id),
        comment,
      ]);
      void queryClient.invalidateQueries({
        queryKey,
        exact: true,
        refetchType: 'none',
      });
      return true;
    } catch (error) {
      if (this.scope === scope && !signal.aborted)
        runInAction(() => {
          this.error = {
            action,
            message:
              error instanceof Error
                ? error.message
                : new LocalizedError('forge.reviewFailed').message,
          };
        });
      return false;
    } finally {
      runInAction(() => (this.pending = null));
    }
  }
}
