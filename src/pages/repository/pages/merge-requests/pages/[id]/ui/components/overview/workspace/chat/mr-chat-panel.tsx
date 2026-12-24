import { t } from '@/shared/lib/i18n';
import { DiffAiThread } from '@/shared/ui/git-diff/ai/ui/components/thread';
import type { MergeRequestDetailVM } from '../../../../../model/merge-request-detail';
export const MrChatPanel = ({ model }: { model: MergeRequestDetailVM }) => {
  return (
    <>
      {(() => {
        if (model.chat.availability)
          return <p class="mr-pane-message">{t(model.chat.availability)}</p>;
        if (!model.chat.thread) return null;
        return (
          <DiffAiThread
            mergeRequest
            focus={model.overviewPanel === 'chat'}
            thread={model.chat.thread}
            onSubmit={model.chat.submit}
          />
        );
      })()}
    </>
  );
};
