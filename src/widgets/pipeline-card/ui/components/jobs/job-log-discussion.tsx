import { t } from '@/shared/lib/i18n';
import { DiffAiThread } from '@/shared/ui/git-diff/ai/ui/components/thread';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import type { JobLogDiscussion } from '../../../model/job-ai/discussion';
export const JobLogDiscussionDialog = (props: {
  discussion: JobLogDiscussion;
  name: string;
}) => {
  return (
    <>
      {props.discussion.open && props.discussion.thread && (
        <GlassDialog
          ref={props.discussion.dialog}
          aria-label={`${t('ai.chatTitle')} · ${props.name}`}
          onClose={(event) => {
            event.stopPropagation();
            props.discussion.onClose();
          }}
          className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto p-0"
        >
          <DiffAiThread
            jobLog
            focus
            readOnly={!props.discussion.hasLog}
            thread={props.discussion.thread}
            onClose={props.discussion.close}
            onSubmit={props.discussion.submit}
          />
        </GlassDialog>
      )}
    </>
  );
};
