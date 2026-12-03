import { withPropsViewModel } from 'mobx-view-model-react';
import { DiffAiThread } from '@/shared/ui/git-diff/ai/ui/components/thread';
import { MrCodexChatVM } from '../../../../../model/chat/mr-codex-chat-vm';

export const MrCodexChat = withPropsViewModel(MrCodexChatVM, ({ model }) => (
  <DiffAiThread
    mergeRequest
    focus={model.payload.active}
    thread={model.thread}
    onSubmit={model.submit}
  />
));
