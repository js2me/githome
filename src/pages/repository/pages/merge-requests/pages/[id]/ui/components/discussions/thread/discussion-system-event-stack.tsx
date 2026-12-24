import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { ChevronDown, Layers } from '@/shared/lib/solid/icons';
import { DiscussionSystemEventStackVM } from '../../../../model/discussions/system-events/stack';
import { formatDiscussionDate } from '../../../../model/merge-request-discussions';
import { AuthorAvatar } from './author-avatar';
import { DiscussionSystemEvent } from './discussion-system-event';
import { formatSystemEventTime } from './format-system-event-time';
export const DiscussionSystemEventStack = withPropsViewModel(
  DiscussionSystemEventStackVM,
  ({ model }) => {
    return (
      <>
        {(() => {
          if (!model.lastNote) return null;
          const count = model.payload.notes.length;
          return (
            <li
              class="mr-discussion-entry"
              data-mr-discussion-stack={model.payload.notes
                .map(({ id }) => id)
                .join(' ')}
            >
              <details
                class="mr-discussion-stack-details"
                data-discussion-event-stack=""
                onToggle={(event) =>
                  model.setExpanded(event.currentTarget.open)
                }
              >
                <summary class="mr-discussion-entry mr-discussion-stack-summary">
                  <span class="mr-discussion-stack-icon" aria-hidden="true">
                    <Layers className="size-3" />
                  </span>
                  <span class="mr-discussion-stack-summary-row">
                    <ChevronDown
                      className="mr-discussion-stack-chevron size-3 shrink-0"
                      aria-hidden="true"
                    />
                    <span
                      class="mr-discussion-stack-action"
                      title={model.action}
                    >
                      {model.action}
                    </span>
                    <span class="mr-discussion-stack-count" aria-hidden="true">
                      ×{count}
                    </span>
                    <span class="sr-only">
                      {t('discussion.systemEventCount', {
                        count,
                      })}
                    </span>
                    <time
                      class="mr-discussion-event-time"
                      dateTime={model.lastNote.created_at}
                      title={formatDiscussionDate(model.lastNote.created_at)}
                    >
                      {formatSystemEventTime(model.lastNote.created_at)}
                    </time>
                  </span>
                </summary>
                {model.expanded && (
                  <ol class="mr-discussion-stack-list">
                    {model.payload.notes.map((note) => (
                      <li class="mr-discussion-entry">
                        <div
                          class="mr-discussion-rail-avatar"
                          aria-hidden="true"
                        >
                          <AuthorAvatar note={note} />
                        </div>
                        <DiscussionSystemEvent
                          note={note}
                          markdownScope={model.payload.markdownScope}
                        />
                      </li>
                    ))}
                  </ol>
                )}
              </details>
            </li>
          );
        })()}
      </>
    );
  },
);
