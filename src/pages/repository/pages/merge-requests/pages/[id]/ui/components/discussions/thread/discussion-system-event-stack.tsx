import { ChevronDown, Layers } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { DiscussionSystemEventStackVM } from '../../../../model/discussions/system-events/stack';
import { formatDiscussionDate } from '../../../../model/merge-request-discussions';
import { AuthorAvatar } from './author-avatar';
import { DiscussionSystemEvent } from './discussion-system-event';
import { formatSystemEventTime } from './format-system-event-time';

export const DiscussionSystemEventStack = withPropsViewModel(
  DiscussionSystemEventStackVM,
  ({ model }) => {
    const { notes, markdownScope } = model.payload;
    const { lastNote, action, expanded } = model;
    if (!lastNote) return null;

    const count = notes.length;

    return (
      <li
        className="mr-discussion-entry"
        data-mr-discussion-stack={notes.map(({ id }) => id).join(' ')}
      >
        <details
          className="mr-discussion-stack-details"
          data-discussion-event-stack=""
          onToggle={(event) => model.setExpanded(event.currentTarget.open)}
        >
          <summary className="mr-discussion-entry mr-discussion-stack-summary">
            <span className="mr-discussion-stack-icon" aria-hidden>
              <Layers className="size-3" />
            </span>
            <span className="mr-discussion-stack-summary-row">
              <ChevronDown
                className="mr-discussion-stack-chevron size-3 shrink-0"
                aria-hidden
              />
              <span className="mr-discussion-stack-action" title={action}>
                {action}
              </span>
              <span className="mr-discussion-stack-count" aria-hidden>
                ×{count}
              </span>
              <span className="sr-only">
                {t('discussion.systemEventCount', { count })}
              </span>
              <time
                className="mr-discussion-event-time"
                dateTime={lastNote.created_at}
                title={formatDiscussionDate(lastNote.created_at)}
              >
                {formatSystemEventTime(lastNote.created_at)}
              </time>
            </span>
          </summary>
          {expanded && (
            <ol className="mr-discussion-stack-list">
              {notes.map((note) => (
                <li className="mr-discussion-entry" key={note.id}>
                  <div className="mr-discussion-rail-avatar" aria-hidden>
                    <AuthorAvatar note={note} />
                  </div>
                  <DiscussionSystemEvent
                    note={note}
                    markdownScope={markdownScope}
                  />
                </li>
              ))}
            </ol>
          )}
        </details>
      </li>
    );
  },
);
