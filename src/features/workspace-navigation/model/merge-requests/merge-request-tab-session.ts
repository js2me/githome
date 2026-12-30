import { action, observableRef } from '@xmob/core';
import type { LoadLatestAiReview } from '@/shared/lib/ai/review-snapshot';
import type { AiReviewContext, GitHomeAiApi } from '@/shared/lib/ai/types';
import { DiscussionDrafts } from '@/shared/lib/diff/review-session/replies';
import {
  aiReviewScope,
  createMergeRequestAiTarget,
} from '@/shared/ui/git-diff/ai/model/context';
import {
  loadAiMergeRequestChat,
  saveAiMergeRequestChat,
} from '@/shared/ui/git-diff/ai/model/store/storage';
import { AiDiscussionThread } from '@/shared/ui/git-diff/ai/model/thread';
import { ReviewTabSession } from '../review-tab-session';

export class MergeRequestTabSession extends ReviewTabSession {
  localCopyId: string | null = null;

  // A tab is keyed by connection, project and IID. Replacing the credentials
  // under an existing connection must not expose the previous user's input.
  private comments?: { scope: string; drafts: DiscussionDrafts };

  commentDrafts(scope: string) {
    if (this.comments?.scope !== scope)
      this.comments = { scope, drafts: new DiscussionDrafts() };
    return this.comments.drafts;
  }

  @observableRef private accessor chat:
    | { scope: string; thread: AiDiscussionThread }
    | undefined;

  get chatBusy() {
    return Boolean(this.chat?.thread.pending);
  }

  chatThread(scope: string) {
    return this.chat?.scope === scope ? this.chat.thread : undefined;
  }

  @action attachChat(api: GitHomeAiApi, context: AiReviewContext) {
    const scope = aiReviewScope(context);
    if (this.chatThread(scope)) return;
    this.disposeChat();
    const { snapshot } = createMergeRequestAiTarget({
      context,
      changes: [],
      complete: false,
    });
    this.chat = {
      scope,
      thread: new AiDiscussionThread(
        loadAiMergeRequestChat(scope) ?? {
          id: 'merge-request-chat',
          original: snapshot,
          latest: snapshot,
          history: { messages: [] },
          updatedAt: 0,
        },
        api,
        (record) => saveAiMergeRequestChat(scope, record),
        '',
      ),
    };
  }

  submitChat(scope: string, loadLatest: LoadLatestAiReview) {
    return this.chatThread(scope)?.submit(
      async (signal) => createMergeRequestAiTarget(await loadLatest(signal)),
      {
        task: 'discuss',
        fullAccess: true,
        authorizeEdit: (target) => aiReviewScope(target.context) === scope,
      },
    );
  }

  @action disposeChat() {
    this.chat?.thread.dispose();
    this.chat = undefined;
  }
}
