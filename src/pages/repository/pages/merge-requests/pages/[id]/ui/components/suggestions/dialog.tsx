import { withViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For, onCleanup } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import {
  ArrowsRotateRight,
  CodeCommit,
  CodeFork,
  FileCode,
  Xmark,
} from '@/shared/lib/solid/icons';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { SuggestionDialogVM } from '../../../model/suggestions/dialog';
import { SuggestedChangeRow } from './row';

export const SuggestionDialog = withViewModel(
  SuggestionDialogVM,
  ({ model }) => {
    const title = createUniqueId();
    const hint = createUniqueId();
    const opener = document.activeElement;
    onCleanup(() =>
      queueMicrotask(() => {
        const target =
          opener instanceof HTMLElement && opener.isConnected
            ? opener
            : document.querySelector<HTMLElement>(
                '[data-testid="mr-suggestions-open"]',
              );
        target?.focus({ preventScroll: true });
      }),
    );
    protectFormHistory({
      history: model.globals.history,
      dirty: () => !!model.message,
      busy: () => model.busy || !!model.prompt,
      writing: () => model.saving,
      confirm: model.discard,
      close: model.parentViewModel.suggestions.close,
    });

    return (
      <>
        <GlassDialog
          className="gh-dialog w-[44rem] open:flex open:flex-col max-sm:[&_.gh-btn]:[--gh-control-height:44px] [@media(pointer:coarse)]:[&_.gh-btn]:[--gh-control-height:44px]"
          data-testid="mr-suggestions-dialog"
          aria-labelledby={title}
          aria-describedby={hint}
          ref={(node) => node?.showModal()}
          closeOnBackdrop={false}
          onCancel={(event) => {
            event.preventDefault();
            model.close();
          }}
        >
          <header class="gh-dialog-head">
            <div class="min-w-0 flex-1">
              <h2 class="gh-dialog-title flex items-center gap-2" id={title}>
                <FileCode
                  className="size-4 shrink-0 text-[var(--glass-accent)]"
                  aria-hidden="true"
                />
                {t('suggestions.title')}
              </h2>
              <p class="gh-hint mt-1 flex max-h-[19dvh] flex-wrap items-center gap-x-2 gap-y-1 overflow-y-auto">
                <bdi>{model.destination}</bdi>
                <span class="flex min-w-0 items-center gap-1">
                  <CodeFork className="size-3 shrink-0" aria-hidden="true" />
                  <bdi class="font-medium font-mono text-fg-default">
                    {model.request.source_branch}
                  </bdi>
                </span>
                <code title={model.request.sha}>
                  {model.request.sha?.slice(0, 8)}
                </code>
              </p>
            </div>
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet"
              data-testid="mr-suggestions-refresh"
              onClick={model.reload}
              aria-label={t('issues.refresh')}
              title={t('issues.refresh')}
              disabled={model.busy}
            >
              <ArrowsRotateRight
                className={model.loading ? 'motion-safe:animate-spin' : ''}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet"
              aria-label={t('common.close')}
              onClick={model.close}
              disabled={model.busy}
            >
              <Xmark aria-hidden="true" />
            </button>
          </header>
          <div
            class="gh-dialog-body min-h-32 overflow-y-auto overscroll-contain text-sm"
            aria-busy={model.busy}
          >
            <p id={hint} class="mb-3 text-[13px] text-fg-muted">
              {model.selection.rows.length === 0
                ? t('suggestions.empty')
                : model.committed || !model.selection.available.size
                  ? t('suggestions.count', {
                      count: model.selection.rows.length,
                    })
                  : t('suggestions.selection')}
            </p>
            <ul class="grid min-w-0 grid-cols-1 gap-3">
              <For each={model.selection.rows}>
                {(item) => <SuggestedChangeRow item={item} />}
              </For>
            </ul>
            {!model.committed &&
              (model.selection.available.size > 0 || !!model.message) && (
                <label class="gh-field mt-4">
                  {t('suggestions.message')}
                  <textarea
                    class="gh-input resize-y"
                    rows={2}
                    data-testid="mr-suggestions-message"
                    value={model.message}
                    placeholder={t('suggestions.defaultMessage')}
                    disabled={model.busy}
                    onInput={(event) =>
                      model.setMessage(event.currentTarget.value)
                    }
                  />
                </label>
              )}
          </div>
          <footer class="gh-dialog-foot">
            {model.problem && (
              <p class="gh-error w-full" role="alert">
                {t(model.problem)}
              </p>
            )}
            {model.committed && (
              <p
                class="me-auto min-w-0 flex-[1_1_16rem] text-[13px] text-[var(--color-success-fg)] [overflow-wrap:anywhere]"
                role="status"
              >
                {t('suggestions.done', { branch: model.request.source_branch })}
              </p>
            )}
            <button
              type="button"
              class="gh-btn"
              data-testid="mr-suggestions-cancel"
              disabled={model.busy}
              onClick={model.close}
            >
              {t(model.committed ? 'common.close' : 'common.cancel')}
            </button>
            {!model.committed && (
              <button
                type="button"
                class="gh-btn gh-btn-primary"
                data-testid="mr-suggestions-apply"
                disabled={!model.canApply}
                onClick={model.apply}
              >
                <CodeCommit aria-hidden="true" />
                {model.saving
                  ? t('suggestions.saving')
                  : t('suggestions.apply', {
                      count: model.selection.changes.length,
                    })}
              </button>
            )}
          </footer>
        </GlassDialog>
        {model.prompt && (
          <ConfirmDialog
            title={t('management.discardTitle')}
            confirmLabel={t('management.discard')}
            danger
            onCancel={model.cancelDiscard}
            onConfirm={model.confirmDiscard}
          >
            {t('management.discardHint')}
          </ConfirmDialog>
        )}
      </>
    );
  },
);
