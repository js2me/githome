import { withPropsViewModel } from 'mobx-view-model-solid';
import { createEffect, createSignal, For, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { needsConfirmation } from '@/shared/api/gitlab/endpoints/projects/management';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import {
  CircleCheck,
  TriangleExclamation,
  Xmark,
} from '@/shared/lib/solid/icons';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { AvatarSettings } from '../../avatar/ui';
import { GroupProtection } from '../../group-rules/ui';
import { hasDraftFields, trackDraft } from '../../model/draft';
import { revealSetting } from '../../model/navigation/fields';
import { sectionLabel } from '../../model/navigation/items';
import type { Section } from '../../model/sections';
import { ResourceVM } from '../../model/vm';
import { ActionPanel } from './actions/panel';
import { PolicyPreview } from './fields/policy-summary';
import { SettingsFields } from './fields/settings';
import { ResourceNavigation } from './navigation';

export const ResourceDialog = withPropsViewModel(ResourceVM, ({ model }) => {
  let body!: HTMLDivElement;
  let dialog: HTMLDialogElement | null;
  let settingsChanged: ReturnType<typeof trackDraft>;
  let actionChanged: ReturnType<typeof trackDraft>;
  const discard = (run: () => void, label = t('management.discard')) =>
    model.ask({
      title: t('management.discardTitle'),
      message: t('management.discardHint'),
      label,
      danger: true,
      run,
    });
  const [pending, setPending] = createSignal<Section[]>([]);
  const select = (section: Section, target?: string) => {
    const run = () => {
      if (model.panel !== section) model.select(section);
      if (target)
        queueMicrotask(() => {
          if (body?.isConnected && model.panel === section)
            revealSetting(body, target);
        });
    };
    if (model.panel === section) return run();
    if (actionChanged?.() || model.avatar?.file || model.groupRules?.edited)
      discard(run);
    else run();
  };
  const dirty = () =>
    !submitted() &&
    !!(
      settingsChanged?.() ||
      model.tools?.edited ||
      model.avatar?.file ||
      model.groupRules?.edited ||
      actionChanged?.()
    );
  const dismiss = () => {
    // The native close event runs later. Release the navigation guard and
    // clear sensitive fields in the same turn that hides the dialog.
    dialog?.close();
    model.payload.close();
  };
  const close = () => {
    if (model.busy) return;
    if (dirty()) discard(dismiss);
    else dismiss();
  };
  const navigate = (action: () => void) => {
    if (model.busy) return;
    const leave = () => {
      dismiss();
      queueMicrotask(action);
    };
    if (dirty()) discard(leave);
    else leave();
  };
  const label = () =>
    t(
      model.payload.initialAction
        ? `management.${model.payload.initialAction}`
        : model.payload.subject?.kind === 'groups'
          ? 'management.group'
          : 'management.project',
    );
  const submitted = () => !!model.success;
  const checkHistory = protectFormHistory({
    history: model.globals.history,
    dirty,
    busy: () =>
      model.busy ||
      !!document.querySelector(
        'dialog[data-resource-child][open][data-blocking]',
      ),
    writing: () => model.writing,
    confirm: (leave) => {
      if (!model.prompt) discard(leave);
    },
    close: dismiss,
  });
  let queued = false;
  const checkDraft = () => {
    checkHistory();
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (!body?.isConnected || !settingsChanged) return;
      const next = model.sections.filter((section) =>
        settingsChanged?.(section),
      );
      if (
        next.length !== pending().length ||
        next.some((key, i) => key !== pending()[i])
      )
        setPending(next);
    });
  };
  const ready = () => !model.payload.subject || !!model.resource;
  const navigation = () => model.sections.length > 0 && !submitted();
  const confirmation = () => needsConfirmation(model.action ?? '');
  const submitLabel = () => {
    const action = model.action;
    if (model.busy) return t('common.saving');
    if (action === 'edit') return t('common.save');
    return action ? t(`management.${action}`) : '';
  };
  createEffect(() => {
    const action = model.action;
    if (!ready() || submitted()) return;
    queueMicrotask(() => {
      if (!body?.isConnected || action !== model.action) return;
      settingsChanged ??= trackDraft(
        body.querySelector('[data-resource-settings]'),
      );
      actionChanged = hasDraftFields(action)
        ? (model.tools?.hasDraft ??
          trackDraft(body.querySelector('[data-resource-action]')))
        : undefined;
      checkDraft();
    });
  });
  createEffect(() => {
    const panel = model.panel;
    if (!ready() || submitted()) return;
    if (model.payload.initialAction && (model.busy || model.error)) return;
    queueMicrotask(() => {
      if (!body?.isConnected || panel !== model.panel) return;
      body.scrollTop = 0;
      if (model.payload.initialAction || model.section !== panel) {
        const input = body.querySelector<HTMLInputElement>(
          'input:enabled:not([type="hidden"])',
        );
        (input ?? body.querySelector('button:enabled'))?.focus({
          preventScroll: true,
        });
      }
    });
  });
  createEffect(() => {
    if (!submitted() || model.busy) return;
    queueMicrotask(() =>
      dialog?.querySelector<HTMLButtonElement>('footer button')?.focus(),
    );
  });
  return (
    <Portal>
      <GlassDialog
        className={cn(
          'gh-dialog resource-dialog',
          navigation() && 'resource-dialog-wide',
          navigation() &&
            model.sections.length <= 6 &&
            'resource-dialog-compact',
        )}
        aria-label={label()}
        ref={(element) => {
          dialog = element;
          element?.showModal();
        }}
        onClose={(event) => {
          const node = event.currentTarget;
          if (!node.isConnected) return;
          if (model.busy || dirty()) {
            node.showModal();
            close();
          } else model.payload.close();
        }}
        closeOnBackdrop={false}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        <form
          class="resource-form"
          onInput={() => {
            if (model.error && !model.busy && model.action === 'edit')
              model.clearError();
            checkDraft();
          }}
          onChange={checkDraft}
          onClick={checkDraft}
          onKeyUp={checkDraft}
          onSubmit={(event) => {
            event.preventDefault();
            if (model.tools || model.busy || model.prompt) return;
            if (model.avatar) return void model.avatar.submit();
            if (model.groupRules) return model.groupRules.propose();
            const form = event.currentTarget;
            const run = () => void model.submit(new FormData(form));
            if (model.action !== 'edit' && settingsChanged?.())
              discard(run, submitLabel());
            else run();
          }}
        >
          <header class="gh-dialog-head">
            <div class="min-w-0">
              <h2 class="gh-dialog-title">{label()}</h2>
              <p class="gh-hint mt-1 truncate" title={model.resource?.fullPath}>
                {model.resource && (
                  <strong class="font-medium text-fg-default">
                    {model.resource.fullPath} · #{model.resource.id} ·{' '}
                  </strong>
                )}
                {model.payload.connection.gitlabUrl}
              </p>
            </div>
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet"
              aria-label={t('common.close')}
              onClick={close}
              disabled={model.busy}
            >
              <Xmark aria-hidden="true" />
            </button>
          </header>
          <div class="resource-layout">
            <Show when={navigation()}>
              <ResourceNavigation select={select} pending={pending()} />
            </Show>
            <div ref={body} class="gh-dialog-body resource-body">
              <Show
                when={!submitted()}
                fallback={
                  <div class="resource-stack">
                    <p
                      role={model.unconfirmed ? 'alert' : 'status'}
                      class="flex items-start gap-2"
                    >
                      {model.unconfirmed ? (
                        <TriangleExclamation
                          aria-hidden="true"
                          className="mt-0.5 shrink-0 text-danger-fg"
                        />
                      ) : (
                        <CircleCheck
                          aria-hidden="true"
                          className="mt-0.5 shrink-0 text-[var(--color-success-fg)]"
                        />
                      )}
                      {model.success}
                    </p>
                    <Show when={model.missing.length}>
                      <ul
                        class="list-disc ps-6 text-sm"
                        data-settings-unconfirmed
                      >
                        <For each={model.missing}>
                          {(row) => <li>{row.label}</li>}
                        </For>
                      </ul>
                    </Show>
                    {model.importedProject && (
                      <button
                        type="button"
                        disabled={model.busy}
                        class="gh-btn justify-self-start"
                        onClick={model.checkImport}
                      >
                        {t('management.checkImport')}
                      </button>
                    )}
                  </div>
                }
              >
                <Show
                  when={ready()}
                  fallback={
                    model.busy && (
                      <p role="status" class="gh-hint">
                        {t('common.loading')}
                      </p>
                    )
                  }
                >
                  <fieldset disabled={model.busy} class="min-w-0">
                    <Show when={navigation() && model.choices.includes('edit')}>
                      <fieldset
                        data-resource-settings
                        disabled={model.action !== 'edit'}
                        hidden={model.action !== 'edit'}
                        class="min-w-0"
                      >
                        <SettingsFields />
                      </fieldset>
                    </Show>
                    <Show when={model.avatar}>
                      <AvatarSettings />
                    </Show>
                    <Show when={model.groupRules}>
                      <GroupProtection />
                    </Show>
                    <Show
                      when={
                        model.action !== 'edit' &&
                        !model.avatar &&
                        !model.groupRules
                      }
                    >
                      <div data-resource-action>
                        <ActionPanel
                          back={() => select(model.section)}
                          navigate={navigate}
                        />
                      </div>
                    </Show>
                  </fieldset>
                </Show>
              </Show>
            </div>
          </div>
          <footer class="gh-dialog-foot">
            {model.error && (
              <p role="alert" class="gh-error resource-error">
                {model.error}
              </p>
            )}
            <Show when={!submitted() && !model.error && pending().length}>
              <span
                class="resource-pending gh-hint"
                data-unsaved-settings
                aria-live="polite"
                title={pending().map(sectionLabel).join(', ')}
              >
                <span class="resource-nav-dot" aria-hidden="true" />
                {t('resourceNav.pending', { count: pending().length })}
              </span>
            </Show>
            <Show
              when={model.groupRules?.draft}
              fallback={
                <button
                  class="gh-btn"
                  type="button"
                  disabled={model.busy}
                  onClick={close}
                >
                  {t(
                    submitted() || model.tools || !model.action
                      ? 'common.close'
                      : 'common.cancel',
                  )}
                </button>
              }
            >
              <button
                type="button"
                data-group-rule-back
                class="gh-btn"
                disabled={model.busy}
                onClick={() => model.groupRules?.cancel()}
              >
                {t('groupRules.back')}
              </button>
              <button
                type="submit"
                data-group-rule-save
                class="gh-btn gh-btn-primary"
                disabled={model.busy || !model.groupRules?.readyToSave}
              >
                {t(model.writing ? 'common.saving' : 'groupRules.check')}
              </button>
            </Show>
            <Show when={model.avatar?.file}>
              <button
                type="submit"
                class="gh-btn gh-btn-primary"
                disabled={model.busy || !model.avatar?.current}
              >
                {t(model.writing ? 'common.saving' : 'resourceAvatar.save')}
              </button>
            </Show>
            <Show when={!submitted() && !model.tools && model.action}>
              <Show
                when={ready()}
                fallback={
                  !model.busy && (
                    <button
                      type="button"
                      class="gh-btn gh-btn-primary"
                      onClick={model.load}
                    >
                      {t('common.retry')}
                    </button>
                  )
                }
              >
                <button
                  type="submit"
                  class={cn(
                    'gh-btn',
                    confirmation() ? 'gh-btn-danger' : 'gh-btn-primary',
                  )}
                  disabled={
                    model.busy ||
                    model.destination === null ||
                    (model.action === 'purge' && !model.purgeAcknowledged) ||
                    (confirmation() &&
                      model.confirmation !== model.resource?.fullPath)
                  }
                >
                  {submitLabel()}
                </button>
              </Show>
            </Show>
          </footer>
        </form>
      </GlassDialog>
      <Show when={model.prompt} keyed>
        {(next) => (
          <ConfirmDialog
            className={
              typeof next.message === 'string'
                ? 'resource-prompt'
                : 'resource-prompt policy-prompt'
            }
            title={next.title}
            confirmLabel={next.label}
            danger={next.danger}
            blocked={model.busy}
            onCancel={() => {
              if (model.prompt === next) model.ask();
            }}
            onConfirm={() => {
              if (model.prompt !== next || model.busy) return;
              model.ask();
              next.run();
            }}
          >
            {typeof next.message === 'string' ? (
              <span class="whitespace-pre-line">{next.message}</span>
            ) : (
              <PolicyPreview summary={next.message} />
            )}
          </ConfirmDialog>
        )}
      </Show>
    </Portal>
  );
});
