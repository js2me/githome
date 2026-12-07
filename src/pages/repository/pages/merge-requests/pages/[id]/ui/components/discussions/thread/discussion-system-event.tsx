import { observer } from 'mobx-react-lite';
import type { GitLabNoteDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import type { GitlabMarkdownScope } from '@/shared/ui/gitlab-markdown/model/vm';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { formatDiscussionDate } from '../../../../model/merge-request-discussions';
import { formatSystemEventTime } from './format-system-event-time';

export const DiscussionSystemEvent = observer(
  ({
    note,
    markdownScope,
  }: {
    note: GitLabNoteDC;
    markdownScope: GitlabMarkdownScope;
  }) => {
    const { name, username } = note.author ?? {};
    const author = name || username || t('review.unknown');
    return (
      <div className="mr-discussion-system-event" data-mr-note-id={note.id}>
        <GitlabUserPopover
          user={note.author}
          connection={markdownScope.connection}
          className="mr-discussion-event-author"
          title={name && username ? `${name} (@${username})` : author}
        >
          {author}
        </GitlabUserPopover>
        <GitLabMarkdown
          {...markdownScope}
          className="mr-discussion-event-body"
          text={note.body}
        />
        <time
          className="mr-discussion-event-time"
          dateTime={note.created_at}
          title={formatDiscussionDate(note.created_at)}
        >
          {formatSystemEventTime(note.created_at)}
        </time>
      </div>
    );
  },
);
