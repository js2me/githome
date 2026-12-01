import { observer } from 'mobx-react-lite';
import type { GitLabDiscussionDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message';
import { groupDiscussionEvents } from '../../../model/discussions/timeline/group-events';
import type { DiscussionsProps } from '../../../model/merge-request-discussions';
import { DiscussionSystemEventStack } from './thread/discussion-system-event-stack';
import { DiscussionThread } from './thread/discussion-thread';
import './discussion.css';

export const MergeRequestDiscussions = observer(
  ({
    discussions,
    ...threadProps
  }: DiscussionsProps & { discussions: GitLabDiscussionDC[] }) => {
    if (discussions.length === 0) {
      return <StatusMessage>{t('review.noCommentsYet')}</StatusMessage>;
    }

    return (
      <ol className="mr-discussion-timeline">
        {groupDiscussionEvents(discussions).map((entry) =>
          entry.kind === 'system-stack' ? (
            <DiscussionSystemEventStack
              key={entry.id}
              notes={entry.notes}
              markdownScope={threadProps.markdownScope}
            />
          ) : (
            <li key={entry.id} className="mr-discussion-entry">
              <DiscussionThread
                {...threadProps}
                discussion={entry.discussion}
              />
            </li>
          ),
        )}
      </ol>
    );
  },
);
