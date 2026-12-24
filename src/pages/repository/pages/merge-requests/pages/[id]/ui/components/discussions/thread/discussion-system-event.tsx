import { createMemo } from 'solid-js';
import type { GitLabNoteDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import type { GitlabMarkdownScope } from '@/shared/ui/gitlab-markdown/model/vm';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { formatDiscussionDate } from '../../../../model/merge-request-discussions';
import { formatSystemEventTime } from './format-system-event-time';
export const DiscussionSystemEvent = (props: {
  note: GitLabNoteDC;
  markdownScope: GitlabMarkdownScope;
}) => {
  const author = createMemo(
    () =>
      props.note.author?.name ||
      props.note.author?.username ||
      t('review.unknown'),
  );
  return (
    <div class="mr-discussion-system-event" data-mr-note-id={props.note.id}>
      <GitlabUserPopover
        user={props.note.author}
        connection={props.markdownScope.connection}
        className="mr-discussion-event-author"
        title={
          props.note.author?.name && props.note.author?.username
            ? `${props.note.author.name} (@${props.note.author.username})`
            : author()
        }
      >
        {author()}
      </GitlabUserPopover>
      <GitLabMarkdown
        {...props.markdownScope}
        className="mr-discussion-event-body"
        text={props.note.body}
      />
      <time
        class="mr-discussion-event-time"
        dateTime={props.note.created_at}
        title={formatDiscussionDate(props.note.created_at)}
      >
        {formatSystemEventTime(props.note.created_at)}
      </time>
    </div>
  );
};
