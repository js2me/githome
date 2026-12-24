import { t } from '@/shared/lib/i18n';
import { DiffAiThread } from '@/shared/ui/git-diff/ai/ui/components/thread';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import type { JobLogDiscussion } from '../../../model/job-ai/discussion';
export const JobLogDiscussionDialog = (_props: {
  discussion: JobLogDiscussion;
  name: string;
}) => {
  return (
    <>
      {(() => {
        if (!_props.discussion.open || !_props.discussion.thread) return null;
        return (
          <GlassDialog
            ref={_props.discussion.dialog}
            aria-label={`${t('ai.chatTitle')} · ${_props.name}`}
            onClose={(event) => {
              event.stopPropagation();
              _props.discussion.onClose();
            }}
            className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto p-0"
          >
            <DiffAiThread
              jobLog
              focus
              readOnly={!_props.discussion.hasLog}
              thread={_props.discussion.thread}
              onClose={_props.discussion.close}
              onSubmit={_props.discussion.submit}
            />
          </GlassDialog>
        );
      })()}
    </>
  );
};
