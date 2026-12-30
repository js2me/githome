import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { roleName } from '../../model/team';
import { SharingDialogVM } from '../model/vm';
import { Lookup } from './components/lookup';
import { Permission } from './components/permission';
import { ImportPreview } from './components/preview';

export const SharingDialog = withPropsViewModel(SharingDialogVM, (props) => {
  const { model, operation } = props;
  const title = createUniqueId();
  const destination = createUniqueId();
  return (
    <GlassDialog
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      className="gh-dialog team-links-dialog w-[32rem] open:flex open:flex-col"
      closeOnBackdrop={false}
      aria-labelledby={title}
      aria-describedby={destination}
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
        <div class="gh-dialog-body wrap-anywhere grid min-h-0 min-w-0 gap-3 overflow-y-auto">
          <div id={destination} class="min-w-0">
            <p class="gh-hint">{props.connection.gitlabUrl}</p>
            <p class="font-medium">
              {t(
                operation.type === 'import'
                  ? 'teamLinks.target'
                  : 'teamLinks.resource',
                { path: model.destination.path },
              )}
            </p>
          </div>
          <Lookup />
          {operation.type === 'revoke' ? (
            <>
              <p class="gh-hint">
                {t('teamLinks.maximum')} · {roleName(operation.group.level)}
                {operation.group.expires && ` · ${operation.group.expires}`}
              </p>
              <p>{t('teamLinks.confirm')}</p>
            </>
          ) : (
            model.selected &&
            (operation.type === 'grant' ? <Permission /> : <ImportPreview />)
          )}
          {model.error && (
            <p role="alert" class="gh-error">
              {t(model.error)}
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
              model.blocked || model.result ? 'common.close' : 'common.cancel',
            )}
          </button>
          {!model.blocked && !model.result && (
            <button
              type="submit"
              disabled={!model.canSubmit}
              class={
                operation.type === 'revoke'
                  ? 'gh-btn gh-btn-danger'
                  : 'gh-btn gh-btn-primary'
              }
            >
              {model.pending ? t('common.loading') : t(model.title)}
            </button>
          )}
        </footer>
      </form>
    </GlassDialog>
  );
});
