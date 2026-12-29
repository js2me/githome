import { withPropsViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { needsConfirmation } from '@/shared/api/gitlab/endpoints/projects/management';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { type Choice, ResourceVM } from '../../model/vm';
import { ExportControls } from './export';
import { ResourceFields } from './fields';
import { ImportFields } from './import';
import { MirrorControls } from './mirrors';
import { PullControls } from './pull';

export const ResourceDialog = withPropsViewModel(ResourceVM, ({ model }) => {
  const close = () => {
    if (!model.busy) model.payload.close();
  };
  const label = () =>
    t(
      !model.payload.subject
        ? 'management.new'
        : model.payload.subject.kind === 'groups'
          ? 'management.group'
          : 'management.project',
    );
  return (
    <GlassDialog
      className="max-h-[90dvh] w-[min(92vw,32rem)] overflow-auto p-5 text-sm"
      aria-label={label()}
      ref={(element) => element?.showModal()}
      onClose={close}
      closeOnBackdrop={!model.busy}
      onCancel={(event) => {
        if (model.busy) event.preventDefault();
      }}
    >
      <form
        class="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void model.submit(new FormData(event.currentTarget));
        }}
      >
        <header>
          <h2 class="font-semibold text-base">{label()}</h2>
          <p class="break-all text-fg-muted text-xs">
            {model.payload.connection.gitlabUrl} ·{' '}
            {model.resource
              ? `${model.resource.fullPath} #${model.resource.id}`
              : 'GitLab'}
          </p>
        </header>
        <Show
          when={!model.success && (!model.payload.subject || model.resource)}
        >
          <fieldset disabled={model.busy} class="grid min-w-0 gap-3">
            <label class="grid gap-1">
              {t('common.actions')}
              <select
                class="glass-input rounded-lg px-3 py-2"
                value={model.action}
                onChange={(event) =>
                  model.select(event.currentTarget.value as Choice)
                }
              >
                <For each={model.choices}>
                  {(action) => (
                    <option value={action}>{t(`management.${action}`)}</option>
                  )}
                </For>
              </select>
            </label>
            <Show when={model.action} keyed>
              {(action) =>
                action === 'importGroup' || action === 'importProject' ? (
                  <ImportFields />
                ) : action === 'pull' ? (
                  <PullControls />
                ) : action === 'export' ? (
                  <ExportControls />
                ) : action === 'mirrors' ? (
                  <MirrorControls />
                ) : (
                  <ResourceFields action={action} />
                )
              }
            </Show>
            <Show when={needsConfirmation(model.action)}>
              <p class="text-[var(--color-danger-fg)]">
                {t(
                  model.action === 'delete'
                    ? 'management.warning'
                    : 'management.affectsChildren',
                )}
              </p>
              <label class="grid gap-1 break-all">
                {t('management.confirm', { path: model.resource?.fullPath })}
                <input
                  required
                  autocomplete="off"
                  class="glass-input rounded-lg px-3 py-2"
                  value={model.confirmation}
                  onInput={(e) => model.confirm(e.currentTarget.value)}
                />
              </label>
            </Show>
          </fieldset>
        </Show>
        {model.error && (
          <p role="alert" class="break-words text-[var(--color-danger-fg)]">
            {model.error}
          </p>
        )}
        {model.success && <p role="status">{model.success}</p>}
        {model.importedProject && (
          <button
            type="button"
            disabled={model.busy}
            class="glass-control rounded-lg px-3 py-2"
            onClick={model.checkImport}
          >
            {t('management.checkImport')}
          </button>
        )}
        <footer class="flex flex-wrap justify-end gap-2">
          <button
            class="glass-control rounded-lg px-3 py-2"
            type="button"
            disabled={model.busy}
            onClick={close}
          >
            {t(model.success || model.tools ? 'common.close' : 'common.cancel')}
          </button>
          <Show when={!model.success && !model.tools}>
            {model.payload.subject && !model.resource ? (
              <button
                class="glass-control rounded-lg px-3 py-2"
                type="button"
                disabled={model.busy}
                onClick={model.load}
              >
                {t(model.busy ? 'common.loading' : 'common.retry')}
              </button>
            ) : (
              <button
                type="submit"
                class={`rounded-lg px-3 py-2 font-semibold disabled:opacity-50 ${model.action === 'delete' ? 'bg-red-700 text-white' : 'glass-primary'}`}
                disabled={
                  model.busy ||
                  (needsConfirmation(model.action) &&
                    model.confirmation !== model.resource?.fullPath)
                }
              >
                {t(
                  model.busy
                    ? 'common.saving'
                    : model.action === 'edit'
                      ? 'common.save'
                      : `management.${model.action}`,
                )}
              </button>
            )}
          </Show>
        </footer>
      </form>
    </GlassDialog>
  );
});
