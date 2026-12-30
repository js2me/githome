import { actionBound, observable, runInAction } from '@xmob/core';
import { CommentDraft } from './drafts';

/** An editor can disappear while its answer is still being posted. */
export class ReplyDraft extends CommentDraft {
  @observable accessor sending = false;
  @observable accessor openInDiff = false;
  @observable accessor openInDiscussion = false;

  @actionBound discard() {
    if (this.sending) return;
    this.body = '';
    this.openInDiff = false;
    this.openInDiscussion = false;
  }

  @actionBound async submit(send: (body: string) => Promise<boolean>) {
    if (this.sending || !this.hasBody) return false;
    const body = this.body;
    this.sending = true;
    let sent = false;
    try {
      sent = await send(body);
      return sent && this.body === body;
    } finally {
      runInAction(() => {
        this.sending = false;
        if (sent && this.body === body) this.discard();
      });
    }
  }
}

export class DiscussionDrafts {
  @observable accessor generalDraft = '';
  private readonly replies = new Map<string, ReplyDraft>();

  readonly reply = (discussionId: string) => {
    let draft = this.replies.get(discussionId);
    if (!draft) {
      draft = new ReplyDraft();
      this.replies.set(discussionId, draft);
    }
    return draft;
  };
}
