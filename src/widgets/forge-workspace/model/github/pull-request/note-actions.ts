import { actionBound, computed, observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import type { GithubReviewComment } from '@/shared/api/github/workspace/review';
import { getDiscussionNoteKey } from '@/shared/lib/gitlab/discussions/note-permissions';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { GithubReviewModel } from '../review';

export class GithubNoteActions {
  constructor(private readonly review: GithubReviewModel) {}

  @observable accessor updatingNoteKey: string | null = null;
  @observable accessor deletingNoteKey: string | null = null;
  @observable accessor updateNoteError: string | null = null;
  @observable accessor deleteNoteError: string | null = null;
  @observable accessor deleteNoteErrorKey: string | null = null;

  @computed get currentUserId() {
    return this.review.account.data?.id ?? null;
  }

  @actionBound clearUpdateError() {
    this.updateNoteError = null;
  }
  @actionBound clearDeleteError() {
    this.deleteNoteError = this.deleteNoteErrorKey = null;
  }

  @actionBound update(discussionId: string, id: number, body: string) {
    if (!body.trim()) return Promise.resolve(false);
    return this.change(discussionId, id, body.trim());
  }

  @actionBound remove(discussionId: string, id: number) {
    return this.change(discussionId, id, null);
  }

  private async change(discussionId: string, id: number, body: string | null) {
    const { scope, inlineKey, parent } = this.review;
    const me = this.currentUserId;
    if (
      !scope ||
      !inlineKey ||
      !me ||
      this.updatingNoteKey ||
      this.deletingNoteKey ||
      !this.review.inline.data?.some(
        (note) => note.id === id && note.user?.id === me,
      )
    )
      return false;

    const key = getDiscussionNoteKey(discussionId, id);
    if (body === null) {
      this.clearDeleteError();
      this.deletingNoteKey = key;
    } else {
      this.clearUpdateError();
      this.updatingNoteKey = key;
    }
    try {
      const { github, resource } = scope;
      const signal = parent.unmountSignal;
      let value: GithubReviewComment | undefined;
      if (body === null) await github.deleteReviewComment(resource, id, signal);
      else value = await github.updateReviewComment(resource, id, body, signal);
      await queryClient.cancelQueries({ queryKey: inlineKey, exact: true });
      queryClient.setQueryData<GithubReviewComment[]>(inlineKey, (items) =>
        value
          ? items?.map((item) => (item.id === id ? value : item))
          : items?.filter(
              (item) => item.id !== id && item.in_reply_to_id !== id,
            ),
      );
      void queryClient.invalidateQueries({
        queryKey: inlineKey,
        exact: true,
        refetchType: 'none',
      });
      return true;
    } catch (error) {
      if (this.review.scope === scope)
        runInAction(() => {
          const message =
            error instanceof Error
              ? error.message
              : new LocalizedError('forge.reviewFailed').message;
          if (body === null) {
            this.deleteNoteErrorKey = key;
            this.deleteNoteError = message;
          } else this.updateNoteError = message;
        });
      return false;
    } finally {
      runInAction(() => {
        this.updatingNoteKey = this.deletingNoteKey = null;
      });
    }
  }
}
