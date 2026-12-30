import { withViewModel } from 'mobx-view-model-solid';
import { createUniqueId, onCleanup, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import { CircleCheck, Comment, Xmark } from '@/shared/lib/solid/icons';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { DiscussionIssueDialogVM } from '../../../../model/discussions/follow-up/dialog';

export const DiscussionIssueDialog = withViewModel(
  DiscussionIssueDialogVM,
  ({ model }) => {
    const title = createUniqueId();
    const hint = createUniqueId();
    const { projectPath, iid, rootId } = model.target;
    const { root } = model.snapshot;
    const author =
      root.author?.name ?? root.author?.username ?? t('review.unknown');
    const file = root.position?.new_path ?? root.position?.old_path;
    const opener = document.activeElement;
    onCleanup(() =>
      queueMicrotask(() => {
        if (opener instanceof HTMLElement && opener.isConnected)
          opener.focus({ preventScroll: true });
      }),
    );
    protectFormHistory({
      history: model.globals.history,
      dirty: () => model.dirty,
      busy: () => model.saving || !!model.prompt,
      writing: () => model.saving,
      confirm: model.discard,
      close: model.source.close,
    });
    return (
      <>
        <GlassDialog
          className="gh-dialog w-[34rem] open:flex open:flex-col max-sm:[&_.gh-btn]:[--gh-control-height:42px]"
          data-thread-issue-dialog
          aria-labelledby={title}
          aria-describedby={hint}
          ref={(node) => node?.showModal()}
          closeOnBackdrop={false}
          onCancel={(event) => {
            event.preventDefault();
            model.close();
          }}
        >
          <header class="gh-dialog-head max-sm:py-2">
            <h2 class="gh-dialog-title" id={title}>
              {t('mrFollow.create')}
            </h2>
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
              aria-label={t('common.close')}
              onClick={model.close}
              disabled={model.saving}
            >
              <Xmark aria-hidden="true" />
            </button>
          </header>
          <div class="gh-dialog-body grid min-h-0 grid-cols-1 gap-3 overflow-y-auto overscroll-contain text-sm [overflow-wrap:anywhere] max-sm:gap-2 max-sm:py-3">
            <p class="font-medium font-mono text-[13px]">
              <bdi>
                {projectPath}!{iid}
              </bdi>
            </p>
            {model.receipt && !model.result ? (
              <section class="grid min-w-0 gap-2">
                <p id={hint} role="alert">
                  {t('mrFollow.uncertain')}
                </p>
                <p class="font-medium">{model.receipt.title}</p>
              </section>
            ) : (
              <Show
                when={model.result}
                fallback={
                  <>
                    <Show when={model.verified && model.showPreview}>
                      <section class="grid min-w-0 grid-cols-1 gap-1.5 rounded-md border border-border-subtle bg-canvas-subtle px-3 py-2.5 text-[13px]">
                        <p class="flex min-w-0 flex-wrap items-center gap-x-2 text-fg-muted">
                          <Comment
                            className="size-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span class="font-medium text-fg-default">
                            {author}
                          </span>
                          <span class="font-mono text-xs">#{rootId}</span>
                        </p>
                        {!!file && (
                          <p class="font-mono text-fg-muted text-xs">{file}</p>
                        )}
                        <blockquote class="line-clamp-3 whitespace-pre-wrap">
                          {root.body}
                        </blockquote>
                      </section>
                    </Show>
                    <label class="gh-field">
                      {t('issues.issueTitle')}
                      <input
                        type="text"
                        class="gh-input"
                        name="title"
                        required
                        maxLength={255}
                        value={model.title}
                        disabled={!model.editable}
                        onInput={(event) =>
                          model.update({ title: event.currentTarget.value })
                        }
                      />
                    </label>
                    <label class="gh-field">
                      {t('review.description')}
                      <textarea
                        class="gh-input resize-y"
                        name="description"
                        rows={3}
                        value={model.description}
                        disabled={!model.editable}
                        onInput={(event) =>
                          model.update({
                            description: event.currentTarget.value,
                          })
                        }
                      />
                    </label>
                    <label class="flex items-center gap-2">
                      <input
                        name="confidential"
                        type="checkbox"
                        class="size-4 shrink-0 accent-brand"
                        checked={model.confidential}
                        disabled={!model.editable}
                        onChange={(event) =>
                          model.update({
                            confidential: event.currentTarget.checked,
                          })
                        }
                      />
                      {t('issues.confidential')}
                    </label>
                    <p class="gh-hint" id={hint}>
                      {t('mrFollow.hint')}
                    </p>
                  </>
                }
              >
                {(issue) => (
                  <section class="grid min-w-0 gap-2">
                    <p
                      role="status"
                      id={hint}
                      data-thread-issue-result={issue().resolution}
                      class="flex items-center gap-2 text-sm"
                    >
                      {issue().resolution === 'resolved' && (
                        <CircleCheck
                          className="size-5 shrink-0 text-[var(--color-success-fg)]"
                          aria-hidden="true"
                        />
                      )}
                      {t(`mrFollow.${issue().resolution}`, {
                        iid: issue().iid,
                      })}
                    </p>
                    <p class="font-medium">{issue().title}</p>
                  </section>
                )}
              </Show>
            )}
          </div>
          <footer class="gh-dialog-foot max-sm:gap-1.5 max-sm:py-2 [&_.gh-btn]:max-w-full [&_.gh-btn]:whitespace-normal">
            {!model.receipt && model.problem && (
              <p
                class="gh-error max-h-[19dvh] w-full overflow-y-auto"
                role="alert"
              >
                {t(model.problem)}
              </p>
            )}
            {model.checking && (
              <p class="gh-hint w-full" role="status">
                {t('mrFollow.checking')}
              </p>
            )}
            <div class="flex min-w-0 items-center justify-end gap-2">
              <button
                type="button"
                class="gh-btn shrink-0"
                data-thread-issue-cancel
                onClick={model.close}
                disabled={model.saving}
              >
                {t(model.receipt ? 'common.close' : 'common.cancel')}
              </button>
              {model.result ? (
                <button
                  type="button"
                  class="gh-btn gh-btn-primary"
                  data-thread-issue-open
                  onClick={model.openIssue}
                >
                  {t('mrFollow.openIssue', { iid: model.result.iid })}
                </button>
              ) : model.receipt ? (
                <button
                  type="button"
                  class="gh-btn gh-btn-primary"
                  data-thread-issue-list
                  onClick={model.openList}
                >
                  {t('issues.title')}
                </button>
              ) : model.canCheck ? (
                <button
                  type="button"
                  class="gh-btn"
                  data-thread-issue-retry
                  onClick={model.check}
                >
                  {t('common.retry')}
                </button>
              ) : (
                <button
                  type="button"
                  class="gh-btn gh-btn-primary"
                  data-thread-issue-submit
                  disabled={!model.canSubmit}
                  onClick={model.submit}
                >
                  {t(model.saving ? 'mrFollow.creating' : 'mrFollow.confirm')}
                </button>
              )}
            </div>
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
