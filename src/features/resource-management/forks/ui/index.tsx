import { withPropsViewModel } from 'mobx-view-model-solid';
import { createEffect, createUniqueId, onCleanup, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import { ArrowRotateLeft, CodeFork } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { ForksVM } from '../model/vm';
import { ForkBranch } from './components/branch';
import { ForkList } from './components/list';
import { ForkReview } from './components/review';
import { ForkStatus } from './components/status';

export const ProjectForks = withPropsViewModel(ForksVM, ({ model }) => {
  const title = createUniqueId();
  const opener = document.activeElement;
  const main = () => model.panel === 'main';
  let form!: HTMLFormElement;
  const label = () => {
    if (model.writing) return t('common.saving');
    if (model.panel === 'branch') return t('forks.compare');
    if (model.panel === 'default') return t('common.save');
    if (model.panel === 'link' && !model.candidate) return t('forks.check');
    return t(model.title);
  };
  protectFormHistory({
    history: model.globals.history,
    dirty: () => false,
    busy: () => model.writing,
    writing: () => model.writing,
    confirm: () => {},
    close: model.payload.onClose,
  });
  onCleanup(() =>
    queueMicrotask(() => {
      if (
        opener instanceof HTMLElement &&
        opener.isConnected &&
        document.activeElement === document.body
      )
        opener.focus({ preventScroll: true });
    }),
  );
  createEffect(() => {
    const selector = model.error
      ? '[role=alert]'
      : main()
        ? '[data-fork-back]'
        : model.panel === 'branch'
          ? '[name=target]'
          : model.panel === 'link' && !model.candidate
            ? '[name=fork-source]'
            : model.panel === 'link' || model.panel === 'detach'
              ? '[name=fork-confirm]'
              : '[data-fork-back]';
    queueMicrotask(() => {
      if (!form?.isConnected) return;
      const body = form.querySelector('.gh-dialog-body');
      if (body) body.scrollTop = 0;
      form.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    });
  });
  return (
    <Portal>
      <GlassDialog
        className="gh-dialog project-forks w-[40rem] overflow-hidden text-sm open:flex open:flex-col"
        aria-labelledby={title}
        data-resource-child
        data-blocking={model.writing || undefined}
        closeOnBackdrop={false}
        ref={(el) => el?.showModal()}
        onCancel={(event) => {
          event.preventDefault();
          event.stopPropagation();
          model.back();
        }}
      >
        <header class="gh-dialog-head">
          <div class="min-w-0">
            <h2 id={title} class="gh-dialog-title flex items-center gap-2">
              <CodeFork
                className="size-5 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
              {t(model.title)}
            </h2>
            <p class="gh-hint mt-1 truncate" title={model.scope.fullPath}>
              {model.scope.fullPath}
            </p>
          </div>
          {main() && (
            <button
              type="button"
              data-fork-refresh
              class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
              disabled={!model.available}
              onClick={model.refresh}
              aria-label={t('issues.refresh')}
              title={t('issues.refresh')}
            >
              <ArrowRotateLeft aria-hidden="true" />
            </button>
          )}
        </header>
        <form
          class="flex min-h-0 flex-col"
          ref={form}
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void model.submit();
          }}
        >
          <div class="gh-dialog-body grid min-h-0 gap-4 overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
            {model.loading && !model.report && (
              <p class="gh-hint" role="status">
                {t('common.loading')}
              </p>
            )}
            {model.error && (
              <p class="gh-error" role="alert" tabindex="-1">
                {t(model.error)}
              </p>
            )}
            {!model.online && (
              <p class="gh-hint" role="status">
                {t('connection.offline')}
              </p>
            )}
            {model.feedback && (
              <p
                class="font-medium"
                role="status"
                data-fork-result
                classList={{
                  'text-[var(--glass-accent)]':
                    model.feedback === 'management.saved' ||
                    model.feedback === 'forks.synced',
                  'text-danger-fg':
                    model.feedback === 'forks.uncertain' ||
                    model.feedback === 'forks.conflict',
                }}
              >
                {t(model.feedback)}
              </p>
            )}
            <Show
              when={main()}
              fallback={
                <fieldset
                  class="grid min-w-0 gap-3"
                  disabled={model.writing || model.loading}
                >
                  <Show
                    when={model.panel === 'branch'}
                    fallback={<ForkReview />}
                  >
                    <ForkBranch />
                  </Show>
                </fieldset>
              }
            >
              <ForkStatus />
              <ForkList />
            </Show>
          </div>
          <footer class="gh-dialog-foot">
            <button
              type="button"
              class="gh-btn"
              data-fork-back
              disabled={model.writing || (!main() && model.loading)}
              onClick={model.back}
            >
              {t(main() ? 'common.close' : 'common.cancel')}
            </button>
            {!main() && (
              <button
                type="submit"
                data-fork-submit
                class="gh-btn"
                disabled={!model.valid}
                classList={{
                  'gh-btn-primary': model.panel !== 'detach',
                  'gh-btn-danger': model.panel === 'detach',
                }}
              >
                {label()}
              </button>
            )}
          </footer>
        </form>
      </GlassDialog>
    </Portal>
  );
});
