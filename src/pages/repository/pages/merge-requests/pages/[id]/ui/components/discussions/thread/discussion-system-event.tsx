import type { GitLabNoteDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import type { GitlabMarkdownScope } from '@/shared/ui/gitlab-markdown/model/vm';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { formatDiscussionDate } from '../../../../model/merge-request-discussions';
import { formatSystemEventTime } from './format-system-event-time';
export const DiscussionSystemEvent = (_props: {
  note: GitLabNoteDC;
  markdownScope: GitlabMarkdownScope;
}) => {
  const _data = derived(() => _props.note.author ?? {});
  const author = derived(
    () => _data.value.name || _data.value.username || t('review.unknown'),
  );
  return (
    <div class="mr-discussion-system-event" data-mr-note-id={_props.note.id}>
      <GitlabUserPopover
        user={_props.note.author}
        connection={_props.markdownScope.connection}
        className="mr-discussion-event-author"
        title={
          _data.value.name && _data.value.username
            ? `${_data.value.name} (@${_data.value.username})`
            : author.value
        }
      >
        {author.value}
      </GitlabUserPopover>
      <GitLabMarkdown
        {..._props.markdownScope}
        className="mr-discussion-event-body"
        text={_props.note.body}
      />
      <time
        class="mr-discussion-event-time"
        dateTime={_props.note.created_at}
        title={formatDiscussionDate(_props.note.created_at)}
      >
        {formatSystemEventTime(_props.note.created_at)}
      </time>
    </div>
  );
};
