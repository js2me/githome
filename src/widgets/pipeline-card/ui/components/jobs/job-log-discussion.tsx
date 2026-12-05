import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { DiffAiThread } from '@/shared/ui/git-diff/ai/ui/components/thread';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import type { JobLogDiscussion } from '../../../model/job-ai/discussion';

export const JobLogDiscussionDialog = observer(
  ({ discussion, name }: { discussion: JobLogDiscussion; name: string }) => {
    const { thread, open } = discussion;
    if (!open || !thread) return null;

    return (
      <GlassDialog
        ref={discussion.dialog}
        aria-label={`${t('ai.chatTitle')} · ${name}`}
        onClose={(event) => {
          event.stopPropagation();
          discussion.onClose();
        }}
        className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto p-0"
      >
        <DiffAiThread
          jobLog
          focus
          readOnly={!discussion.hasLog}
          thread={thread}
          onClose={discussion.close}
          onSubmit={discussion.submit}
        />
      </GlassDialog>
    );
  },
);
