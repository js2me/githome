import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Lock, Tag } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { VersionDialogVM } from '../model/vm';
import { AssetFields } from './components/asset-fields';
import { ConfirmRemoval } from './components/confirm';
import { Overview } from './components/overview';
import { ReleaseFields } from './components/release-fields';

export const VersionDialog = withPropsViewModel(VersionDialogVM, (props) => {
  const { model } = props;
  const title = createUniqueId();
  return (
    <GlassDialog
      className="gh-dialog version-dialog w-[33rem] open:flex open:flex-col"
      aria-labelledby={title}
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      closeOnBackdrop={false}
      onCancel={(event) => {
        event.preventDefault();
        model.close();
      }}
    >
      <header class="gh-dialog-head">
        <h2 id={title} class="gh-dialog-title">
          {t(model.title)}
        </h2>
      </header>
      <form
        class="flex min-h-0 flex-col text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          void model.submit();
        }}
      >
        <div class="gh-dialog-body wrap-anywhere grid min-h-0 gap-4 overflow-y-auto">
          <div class="version-target rounded-lg bg-canvas-muted px-3 py-2">
            <p class="gh-hint">{model.scope.projectPath}</p>
            <code
              class="text-fg-muted text-xs"
              title={model.state?.tag.commit.id}
            >
              {model.state?.tag.commit.id?.slice(0, 8)}
            </code>
            <p class="col-span-full flex min-w-0 items-center gap-1.5 font-medium">
              <Tag className="size-4 shrink-0" aria-hidden="true" />
              <span>{model.scope.name}</span>
              {model.state?.tag.protected && (
                <Lock
                  aria-label={t('versions.protectedTag')}
                  className="size-3.5 shrink-0"
                />
              )}
            </p>
          </div>
          {model.state ? (
            model.pane === 'summary' ? (
              <Overview />
            ) : model.removing ? (
              <ConfirmRemoval />
            ) : model.pane === 'create' || model.pane === 'edit' ? (
              <ReleaseFields />
            ) : (
              <AssetFields />
            )
          ) : (
            !model.error && <p role="status">{t('common.loading')}</p>
          )}
          {model.error && (
            <p role="alert" class="gh-error">
              {t(model.error)}
            </p>
          )}
          {!model.online && (
            <p role="status" class="gh-hint">
              {t('connection.offline')}
            </p>
          )}
        </div>
        <footer class="gh-dialog-foot">
          <button
            type="button"
            class="gh-btn"
            disabled={model.pending}
            onClick={model.close}
          >
            {t(
              model.pane === 'summary' || model.blocked
                ? 'common.close'
                : 'common.cancel',
            )}
          </button>
          <Show when={!model.blocked}>
            {model.error && !model.state && (
              <button class="gh-btn" type="button" onClick={model.load}>
                {t('common.retry')}
              </button>
            )}
            {model.pane !== 'summary' && (
              <button
                type="submit"
                disabled={!model.canSubmit}
                class={
                  model.removing
                    ? 'gh-btn gh-btn-danger'
                    : 'gh-btn gh-btn-primary'
                }
              >
                {t(
                  model.pending
                    ? 'common.loading'
                    : model.removing
                      ? model.title
                      : 'common.save',
                )}
              </button>
            )}
          </Show>
        </footer>
      </form>
    </GlassDialog>
  );
});
