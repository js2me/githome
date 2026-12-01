import { observer } from 'mobx-react-lite';
import type { GitLabDiscussionDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message';
import type { DiscussionsProps } from '../../../model/merge-request-discussions';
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
        {discussions.map((discussion) => (
          <li key={discussion.id} className="mr-discussion-entry">
            <DiscussionThread {...threadProps} discussion={discussion} />
          </li>
        ))}
      </ol>
    );
  },
);
