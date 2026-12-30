import { withViewModel } from 'mobx-view-model-solid';
import { createEffect, createUniqueId, For, onCleanup } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import { ArrowsRotateRight, CommentDot, Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { DraftDialogVM } from '../../../model/draft-review/dialog';
import { ReviewConfirmation } from './confirmation';
import { DraftNoteRow } from './note';
import { ReviewDecisionField } from './outcome';

export const ReviewDraftDialog = withViewModel(DraftDialogVM, ({ model }) => {
  const { review } = model;
  const title = createUniqueId();
  const opener = document.activeElement;
  const focus = opener?.closest('details')?.querySelector('summary') ?? opener;
  onCleanup(() =>
    queueMicrotask(() => {
      if (focus instanceof HTMLElement && focus.isConnected)
        focus.focus({ preventScroll: true });
    }),
  );
  protectFormHistory({
    history: model.globals.history,
    dirty: () => model.dirty,
    busy: () => review.saving || !!model.prompt,
    writing: () => review.saving,
    confirm: model.discard,
    close: review.close,
  });
  return (
    <>
      <GlassDialog
        className="draft-review gh-dialog w-[40rem] open:flex open:flex-col"
        aria-labelledby={title}
        ref={(node) => node?.showModal()}
        closeOnBackdrop={false}
        onCancel={(event) => {
          event.preventDefault();
          if (model.editing) model.cancelEdit();
          else model.close();
        }}
      >
        <header class="gh-dialog-head max-sm:py-2.5">
          <div class="min-w-0 flex-1">
            <h2 id={title} class="gh-dialog-title flex items-center gap-2">
              <CommentDot
                className="size-4 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
              {t(
                review.notes.length
                  ? 'draftReview.title'
                  : 'draftReview.submit',
              )}
            </h2>
            <p class="gh-hint mt-1">{model.destination}</p>
          </div>
          <button
            type="button"
            class="gh-btn gh-btn-icon gh-btn-quiet"
            data-draft-refresh
            aria-label={t('issues.refresh')}
            title={t('issues.refresh')}
            disabled={review.saving || review.loading}
            onClick={model.reload}
          >
            <ArrowsRotateRight aria-hidden="true" />
          </button>
          <button
            type="button"
            class="gh-btn gh-btn-icon gh-btn-quiet"
            data-draft-close
            aria-label={t('common.close')}
            disabled={review.saving}
            onClick={model.close}
          >
            <Xmark aria-hidden="true" />
          </button>
        </header>
        <div class="gh-dialog-body min-h-0 overflow-y-auto overscroll-contain text-sm max-sm:py-3">
          {review.notes.length > 0 && (
            <p class="gh-hint">{t('draftReview.private')}</p>
          )}
          {review.notes.length > 1 && !model.editing && (
            <label class="mt-2 flex min-h-8 cursor-pointer items-center gap-2 border-border-default border-b text-[13px]">
              <input
                type="checkbox"
                class="size-4 shrink-0 accent-[var(--color-brand)]"
                data-draft-select-all
                disabled={!model.canChange}
                checked={model.allSelected}
                ref={(node) => {
                  createEffect(() => {
                    node.indeterminate =
                      !!model.selected.length && !model.allSelected;
                  });
                }}
                onChange={(event) =>
                  model.toggleAll(event.currentTarget.checked)
                }
              />
              {t('draftReview.selectAll')}
              <span class="gh-hint ms-auto tabular-nums" role="status">
                {t('draftReview.selected', {
                  count: model.selected.length,
                  total: review.notes.length,
                })}
              </span>
            </label>
          )}
          {review.loading && (
            <p class="py-5 text-fg-muted" role="status">
              {t('common.loading')}
            </p>
          )}
          {review.unpublished.size > 0 && (
            <p class="gh-error mt-2" role="alert" data-draft-warning>
              {t('draftReview.partial', { count: review.unpublished.size })}
              {review.decisionWithheld && ` ${t('draftReview.withheld')}`}
            </p>
          )}
          {model.rows.length ? (
            <ul class="divide-y divide-border-default">
              <For each={model.rows}>
                {(note) => <DraftNoteRow note={note} />}
              </For>
            </ul>
          ) : (
            !review.loading &&
            !review.problem &&
            !review.message && <p class="gh-hint">{t('draftReview.empty')}</p>
          )}
          {model.showForm && (
            <div class="mt-2 grid gap-3 border-border-default border-t pt-4 max-sm:mt-1 max-sm:gap-2 max-sm:pt-3">
              <ReviewDecisionField />
              <label class="gh-field">
                {t(
                  model.selected.length
                    ? 'draftReview.summary'
                    : 'draftReview.summaryRequired',
                )}
                <textarea
                  rows={3}
                  class="gh-input resize-y scroll-mb-2"
                  data-draft-summary
                  required={!model.selected.length}
                  disabled={review.saving}
                  value={model.summary}
                  onFocus={(event) =>
                    event.currentTarget.scrollIntoView({
                      block: 'nearest',
                      behavior: 'instant',
                    })
                  }
                  onInput={(event) =>
                    model.setSummary(event.currentTarget.value)
                  }
                />
              </label>
            </div>
          )}
        </div>
        <footer class="gh-dialog-foot max-sm:py-2.5">
          {review.problem && (
            <div class="flex w-full flex-wrap items-center justify-between gap-2">
              <p class="gh-error flex-1" role="alert">
                {t(review.problem)}
                {review.decisionWithheld &&
                  !review.unpublished.size &&
                  ` ${t('draftReview.withheld')}`}
              </p>
              <button
                type="button"
                class="gh-btn gh-btn-sm"
                onClick={model.reload}
                disabled={review.loading || review.saving}
              >
                {t('issues.refresh')}
              </button>
            </div>
          )}
          {review.message && (
            <p class="gh-hint me-auto" role="status">
              {t(review.message)}
            </p>
          )}
          <button
            type="button"
            class="gh-btn"
            classList={{
              'max-sm:hidden': model.showForm,
            }}
            onClick={model.close}
            disabled={review.saving}
          >
            {t('common.close')}
          </button>
          {model.showForm && (
            <button
              type="button"
              class="gh-btn gh-btn-primary max-sm:w-full"
              disabled={!model.canPublishAll}
              data-draft-publish-all
              onClick={model.publishAll}
            >
              {review.saving ? t('common.loading') : model.publishLabel}
            </button>
          )}
        </footer>
      </GlassDialog>
      <ReviewConfirmation />
    </>
  );
});
