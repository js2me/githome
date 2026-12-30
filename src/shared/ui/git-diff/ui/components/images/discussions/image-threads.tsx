import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { internalNote } from '@/shared/lib/gitlab/discussions/internal';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { Check, ChevronDown } from '@/shared/lib/solid/icons';
import { InternalNoteLabel } from '@/shared/ui/internal-note-label/ui';
import { GitDiffVM } from '../../../../model/vm';
import { DiffCommentFormRow } from '../../diff-rows/discussions/diff-comment-form-row';
import { FileThread } from '../../file/file-thread';

export const ImageThreads = (props: { fileKey: string }) => {
  const parent = useViewModel(GitDiffVM);
  const file = parent.fileByKey(props.fileKey);
  if (!file?.images) return null;
  const notes = file.images.notes;
  return (
    <Show
      when={notes.threads.length || notes.draftPins.length || notes.selected}
    >
      <div
        class="diff-image-threads"
        ref={(element) => bindElement(element, () => notes.attach)}
      >
        <Show when={notes.selected}>
          {(point) => (
            <DiffCommentFormRow
              imageLabel={t('diff.imagePointHere', {
                x: point().x,
                y: point().y,
              })}
              readOnly={!notes.canCreate}
              draftReview={parent.payload.draftReview}
              markdownScope={parent.payload.markdownScope}
              errorMessage={notes.error}
              isSubmitting={notes.sending || parent.payload.isSubmittingComment}
              draft={notes.draft}
              setBody={notes.setBody}
              onCancel={notes.cancel}
              onSubmit={notes.submit}
            />
          )}
        </Show>
        <For each={notes.threads}>
          {({ thread, point, number }) => {
            const item = thread.notes[0];
            const expanded = () => notes.expanded.has(thread.discussionId);
            const toggle = () => notes.toggleThread(thread.discussionId);
            return (
              <div>
                <button
                  type="button"
                  data-image-thread={thread.discussionId}
                  class="diff-image-thread"
                  aria-expanded={expanded()}
                  onClick={toggle}
                >
                  <span
                    class="diff-image-number"
                    data-resolved={thread.resolved ? '' : undefined}
                  >
                    {number}
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <strong>
                        {item.author?.name ||
                          item.author?.username ||
                          t('review.unknown')}
                      </strong>
                      {internalNote(item) && <InternalNoteLabel />}
                      <span class="text-fg-muted text-xs">
                        {point
                          ? `X ${point.x}, Y ${point.y}`
                          : t('diff.imagePointDetached')}
                      </span>
                      {thread.resolved && (
                        <span class="inline-flex items-center gap-1 text-fg-muted text-xs">
                          <Check className="size-3.5" aria-hidden="true" />
                          {t('common.resolved')}
                        </span>
                      )}
                    </span>
                    {!expanded() && (
                      <span class="block truncate text-fg-muted">
                        {item.body}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={expanded() ? 'size-4 rotate-180' : 'size-4'}
                    aria-hidden="true"
                  />
                </button>
                <Show when={expanded()}>
                  <FileThread
                    thread={thread}
                    change={file.change}
                    onReply={file.comments.replyToThread}
                    expanded
                    onToggleExpand={toggle}
                  />
                </Show>
              </div>
            );
          }}
        </For>
        <For each={notes.draftPins}>
          {(pin) => (
            <button
              type="button"
              data-image-draft={pin.id}
              class="diff-image-thread"
              onClick={() => notes.reveal(pin.id)}
            >
              <span class="diff-image-number" data-pin-draft>
                {pin.number}
              </span>
              <strong>{t('diff.imagePointDraftLabel')}</strong>
              <span class="text-fg-muted text-xs">
                X {pin.point.x}, Y {pin.point.y}
              </span>
            </button>
          )}
        </For>
      </div>
    </Show>
  );
};
