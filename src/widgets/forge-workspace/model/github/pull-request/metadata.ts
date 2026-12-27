import { actionBound, computed, observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import type {
  GithubReaction,
  GithubVote,
} from '@/shared/api/github/workspace/pull-request/metadata';
import { forgeKey } from '@/shared/lib/forge/keys';
import { createForgeList } from '@/shared/lib/forge/queries';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';
import type { GithubReviewModel } from '../review';

class Owner {
  constructor(readonly review: GithubReviewModel) {}
}
type Scope = NonNullable<GithubReviewModel['scope']>;
const reactionKey = ({ session, resource }: Scope) =>
  forgeKey(session, 'pull-reactions', resource.repositoryId, resource.number);

export class GithubPullMetadata extends Owner {
  @observable accessor busy = false;
  @observable accessor error: string | null = null;
  @observable accessor editingLabels = false;

  readonly labels = createForgeList(
    this.review.parent.unmountSignal,
    () => (this.editingLabels ? this.review.scope : null),
    ({ session, resource }) =>
      forgeKey(session, 'github-labels', resource.repositoryId),
    ({ github, resource }, cursor, signal) =>
      github.listLabels(resource.repositoryId, cursor, signal),
  );

  readonly reactions = createScopedQuery({
    scope: () => this.review.scope,
    disabledKey: ['github-reactions', null],
    abortSignal: this.review.parent.unmountSignal,
    queryKey: reactionKey,
    queryOptions: { retry: false },
    queryFn: async ({ github, resource }, signal) => {
      const items: GithubReaction[] = [];
      const seen = new Set<string>();
      let cursor: string | undefined;
      do {
        const page = await github.listPullReactions(resource, cursor, signal);
        items.push(...page.items);
        cursor = page.nextCursor;
        if (cursor && seen.has(cursor)) break;
        if (cursor) seen.add(cursor);
      } while (cursor);
      return items;
    },
  });

  @computed get appliedLabels() {
    return this.review.parent.pullRequest.data?.labels ?? [];
  }
  @computed get availableLabels() {
    return (
      this.labels.data?.pages
        .flatMap(({ items }) => items)
        .filter(
          ({ id }) => !this.appliedLabels.some((label) => label.id === id),
        ) ?? []
    );
  }
  @computed get canSetLabels() {
    return Boolean(this.review.pullActions.permissions.data?.permissions?.push);
  }

  vote(content: GithubVote) {
    const viewer = this.review.account.data?.id;
    return this.reactions.data?.find(
      (reaction) =>
        reaction.user?.id === viewer && reaction.content === content,
    );
  }

  voteCount(content: GithubVote) {
    return (
      this.reactions.data?.filter((reaction) => reaction.content === content)
        .length ?? 0
    );
  }

  @actionBound toggleLabels() {
    this.editingLabels = !this.editingLabels;
  }
  @actionBound reset() {
    this.editingLabels = false;
    this.error = null;
  }

  @actionBound async changeLabel(label: string, add: boolean) {
    if (!this.canSetLabels || !label) return;
    await this.run(async ({ github, resource }, signal) => {
      if (add) await github.addPullLabel(resource, label, signal);
      else await github.removePullLabel(resource, label, signal);
      await this.review.parent.pullRequest.refetch();
    });
  }

  @actionBound async react(content: GithubVote) {
    if (this.review.account.data?.id == null || !this.reactions.data) return;
    const current = this.vote(content);
    await this.run(async (scope, signal) => {
      const { github, resource } = scope;
      const value = current
        ? undefined
        : await github.addPullReaction(resource, content, signal);
      if (current)
        await github.removePullReaction(resource, current.id, signal);
      const key = reactionKey(scope);
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      queryClient.setQueryData<GithubReaction[]>(key, (items) => {
        const filtered = (items ?? []).filter(
          ({ id }) => id !== current?.id && id !== value?.id,
        );
        return value ? [...filtered, value] : filtered;
      });
    });
  }

  private async run(
    action: (scope: Scope, signal: AbortSignal) => Promise<void>,
  ) {
    const scope = this.review.scope;
    if (!scope || this.busy) return;
    this.busy = true;
    this.error = null;
    try {
      await action(scope, this.review.parent.unmountSignal);
    } catch (error) {
      if (this.review.scope === scope)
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
