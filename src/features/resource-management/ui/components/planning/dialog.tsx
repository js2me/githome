import { useViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createSignal,
  createUniqueId,
  type JSX,
  onCleanup,
  Show,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import {
  ArrowRotateLeft,
  Flag,
  Picture,
  Plus,
  Tag,
} from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import type { BadgesVM } from '../../../badges/model/vm';
import type { LabelsVM } from '../../../labels/model/vm';
import type { MilestonesVM } from '../../../milestones/model/vm';
import './planning.css';

export function PlanningDialog(props: {
  kind: 'labels' | 'milestones' | 'badges';
  children: JSX.Element;
}) {
  const model = useViewModel<LabelsVM | MilestonesVM | BadgesVM>();
  const prefix = props.kind === 'labels' ? 'resourceLabels' : props.kind;
  const Icon = { labels: Tag, milestones: Flag, badges: Picture }[props.kind];
  const title = createUniqueId();
  const opener = document.activeElement;
  let form!: HTMLFormElement;
  const [discard, setDiscard] = createSignal<() => void>();
  const confirm = (next: () => void) => {
    if (!discard()) setDiscard(() => next);
  };
  const check = protectFormHistory({
    history: model.globals.history,
    dirty: () => model.dirty,
    busy: () => model.writing,
    writing: () => model.writing,
    confirm,
    close: model.payload.onClose,
  });
  const close = () => {
    if (model.writing) return;
    if (discard()) setDiscard(undefined);
    else if (model.dirty) confirm(model.back);
    else model.back();
  };
  const refresh = () =>
    model.dirty ? confirm(model.refresh) : void model.refresh();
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
    if (model.loading || model.writing) return;
    const selector = discard()
      ? 'footer button:enabled'
      : model.review
        ? '[name=confirm-badge],[name=confirm-label],[name=confirm-milestone],footer button:enabled'
        : model.draft
          ? '[name=badge-name],[name=label-name],[name=milestone-title]'
          : 'input[type=search]';
    const blocked = model.blocked;
    queueMicrotask(() => {
      if (!form?.isConnected) return;
      const focus = form.querySelector<HTMLElement>(
        blocked ? '[role=alert][tabindex]' : selector,
      );
      (
        focus ?? form.querySelector<HTMLElement>('footer button:enabled')
      )?.focus({ preventScroll: true });
    });
  });
  return (
    <Portal>
      <GlassDialog
        className={`gh-dialog planning-dialog w-[37rem] overflow-hidden text-sm open:flex open:flex-col resource-${props.kind}`}
        data-resource-child
        data-blocking={model.dirty || model.writing || undefined}
        aria-labelledby={title}
        closeOnBackdrop={false}
        ref={(dialog) => dialog?.showModal()}
        onCancel={(event) => {
          event.preventDefault();
          event.stopPropagation();
          close();
        }}
      >
        <header class="gh-dialog-head">
          <div class="min-w-0">
            <h2 id={title} class="gh-dialog-title flex items-center gap-2">
              <Icon
                className="size-5 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
              {t(model.title)}
            </h2>
            <p class="gh-hint mt-1 truncate" title={model.scope.fullPath}>
              {t(
                model.scope.kind === 'projects'
                  ? 'resourceLabels.project'
                  : 'resourceLabels.group',
              )}{' '}
              · <bdi>{model.scope.fullPath}</bdi>
            </p>
          </div>
          {(model.main || model.blocked) && (
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet"
              data-plan-refresh
              aria-label={t(`${prefix}.refresh`)}
              title={t(`${prefix}.refresh`)}
              disabled={
                model.loading || model.writing || !!discard() || !model.online
              }
              onClick={refresh}
            >
              <ArrowRotateLeft aria-hidden="true" />
            </button>
          )}
        </header>
        <form
          ref={form}
          class="flex min-h-0 flex-col"
          onInput={check}
          onChange={check}
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!discard() && !model.main) void model.submit();
          }}
        >
          <div class="gh-dialog-body grid min-h-0 gap-3 overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
            {model.loading && (
              <p class="gh-hint" role="status">
                {t('common.loading')}
              </p>
            )}
            {model.error && (
              <p tabindex="-1" role="alert" class="gh-error">
                {t(model.error)}
              </p>
            )}
            {!model.online && (
              <p role="status" class="gh-hint">
                {t('connection.offline')}
              </p>
            )}
            <Show when={model.report}>
              <fieldset
                class="grid min-w-0 gap-3"
                disabled={model.writing || model.blocked || !!discard()}
              >
                {props.children}
              </fieldset>
            </Show>
          </div>
          <footer class="gh-dialog-foot">
            <Show
              when={!discard()}
              fallback={
                <>
                  <p role="alert" class="me-auto">
                    {t('management.discardTitle')}
                  </p>
                  <button type="button" class="gh-btn" onClick={close}>
                    {t('mrManage.keep')}
                  </button>
                  <button
                    type="button"
                    data-plan-discard
                    class="gh-btn gh-btn-danger"
                    onClick={() => {
                      const action = discard();
                      setDiscard(undefined);
                      action?.();
                    }}
                  >
                    {t('management.discard')}
                  </button>
                </>
              }
            >
              {model.feedback && (
                <span class="gh-hint me-auto" role="status">
                  {t('management.saved')}
                </span>
              )}
              <button
                type="button"
                class="gh-btn"
                data-plan-back
                disabled={model.writing}
                onClick={close}
              >
                {t(
                  model.main
                    ? model.nested && !model.loading && model.online
                      ? 'resourceLabels.back'
                      : 'common.close'
                    : 'common.cancel',
                )}
              </button>
              <Show when={model.main && model.report?.access.create}>
                <button
                  type="button"
                  class="gh-btn gh-btn-primary"
                  data-plan-add
                  disabled={!model.writable}
                  onClick={() => model.start()}
                >
                  <Plus aria-hidden="true" />
                  {t(`${prefix}.add`)}
                </button>
              </Show>
              <Show when={!model.main}>
                <button
                  type="submit"
                  class="gh-btn"
                  classList={{
                    'gh-btn-primary': !model.destructive,
                    'gh-btn-danger': model.destructive,
                  }}
                  disabled={!model.canSubmit}
                >
                  {t(
                    model.writing
                      ? 'common.saving'
                      : model.review
                        ? model.review.type === 'delete'
                          ? 'management.delete'
                          : model.title
                        : 'common.save',
                  )}
                </button>
              </Show>
            </Show>
          </footer>
        </form>
      </GlassDialog>
    </Portal>
  );
}
