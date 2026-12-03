import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { DiffAiThread } from '@/shared/ui/git-diff/ai/ui/components/thread';
import type { MergeRequestDetailVM } from '../../../../../model/merge-request-detail';

export const MrChatPanel = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const { chat } = model;
    const { availability, thread } = chat;
    if (availability)
      return <p className="mr-pane-message">{t(availability)}</p>;
    if (!thread) return null;

    return (
      <DiffAiThread
        mergeRequest
        focus={model.overviewPanel === 'chat'}
        thread={thread}
        onSubmit={chat.submit}
      />
    );
  },
);
