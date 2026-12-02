import { reaction } from 'mobx';
import type { LoadLatestAiReview } from '@/shared/lib/ai/review-snapshot';
import type { AiReviewContext, GitHomeAiApi } from '@/shared/lib/ai/types';
import { VM } from '@/shared/lib/view-models/vm';
import {
  aiReviewScope,
  createMergeRequestAiTarget,
} from '@/shared/ui/git-diff/ai/model/context';
import { AiDiscussionThread } from '@/shared/ui/git-diff/ai/model/thread';
import {
  loadAiMergeRequestChat,
  saveAiMergeRequestChat,
} from '@/shared/ui/git-diff/ai/store/storage';

interface MrCodexChatProps {
  api: GitHomeAiApi;
  active: boolean;
  onBusyChange: (busy: boolean) => void;
  context: AiReviewContext;
  loadLatest: LoadLatestAiReview;
}

export class MrCodexChatVM extends VM<MrCodexChatProps> {
  readonly thread = this.createThread();

  private createThread() {
    const { api, context } = this.payload;
    const scope = aiReviewScope(context);
    const { snapshot } = createMergeRequestAiTarget({
      context,
      changes: [],
      complete: false,
    });
    return new AiDiscussionThread(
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
    );
  }

  readonly submit = () => {
    void this.thread.submit(async (signal) =>
      createMergeRequestAiTarget(await this.payload.loadLatest(signal)),
    );
  };

  willMount() {
    reaction(
      () => Boolean(this.thread.pending),
      (busy) => this.payload.onBusyChange(busy),
      { signal: this.unmountSignal },
    );
  }

  willUnmount() {
    this.thread.dispose();
    this.payload.onBusyChange(false);
  }
}
