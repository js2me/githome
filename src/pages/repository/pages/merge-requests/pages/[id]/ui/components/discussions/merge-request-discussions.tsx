import { observer } from 'mobx-react-lite';
import type { GitLabDiscussionDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { collapseRoutineDiscussionEventsKey } from '@/shared/lib/storage';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { DiscussionScrollTarget } from '../../../model/changes/reviewed-files/discussion-cursor';
import { groupDiscussionEvents } from '../../../model/discussions/timeline/group-events';
import type { DiscussionsProps } from '../../../model/merge-request-discussions';
import { DiscussionSystemEventStack } from './thread/discussion-system-event-stack';
import { DiscussionThread } from './thread/discussion-thread';
import './discussion.css';

export const MergeRequestDiscussions = observer(
  ({
    discussions,
    scrollTarget,
    ...threadProps
  }: DiscussionsProps & {
    discussions: GitLabDiscussionDC[];
    scrollTarget?: DiscussionScrollTarget;
  }) => {
    if (discussions.length === 0) {
      return <StatusMessage>{t('review.noCommentsYet')}</StatusMessage>;
    }

    return (
      <ol className="mr-discussion-timeline">
        {groupDiscussionEvents(
          discussions,
          collapseRoutineDiscussionEventsKey.value,
        ).map((entry) =>
          entry.kind === 'system-stack' ? (
            <DiscussionSystemEventStack
              key={entry.routine ? `routine:${entry.id}` : entry.id}
              notes={entry.notes}
              markdownScope={threadProps.markdownScope}
              routine={entry.routine}
            />
          ) : (
            <li
              key={entry.id}
              className="mr-discussion-entry"
              data-mr-discussion-id={entry.id}
            >
              <DiscussionThread
                {...threadProps}
                discussion={entry.discussion}
                scrollTarget={
                  scrollTarget?.discussionId === entry.id
                    ? scrollTarget
                    : undefined
                }
              />
            </li>
          ),
        )}
      </ol>
    );
  },
);
