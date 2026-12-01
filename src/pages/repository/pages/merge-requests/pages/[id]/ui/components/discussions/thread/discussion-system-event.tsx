import { observer } from 'mobx-react-lite';
import type { GitLabNoteDC } from '@/shared/api/gitlab';
import { getLocale, t } from '@/shared/lib/i18n';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/gitlab-markdown';
import type { GitlabMarkdownScope } from '@/shared/ui/gitlab-markdown/model';
import { formatDiscussionDate } from '../../../../model/merge-request-discussions';

const formatEventTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(getLocale(), {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
};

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
      <div className="mr-discussion-system-event">
        <span
          className="mr-discussion-event-author"
          title={name && username ? `${name} (@${username})` : author}
        >
          {author}
        </span>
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
          {formatEventTime(note.created_at)}
        </time>
      </div>
    );
  },
);
