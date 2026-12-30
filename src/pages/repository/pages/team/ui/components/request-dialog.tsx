import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { RequestDialogVM } from '../../model/request-dialog';
import { roleName } from '../../model/team';

export const RequestDialog = withPropsViewModel(RequestDialogVM, (props) => {
  const { model, request } = props;
  const titleId = createUniqueId();
  const subjectId = createUniqueId();
  const label = () =>
    t(props.approve ? 'team.approveRequest' : 'team.denyRequest');
  return (
    <GlassDialog
      className="gh-dialog w-[30rem] open:flex open:flex-col"
      ref={(node) => node?.showModal()}
      closeOnBackdrop={false}
      aria-labelledby={titleId}
      aria-describedby={subjectId}
      onCancel={(event) => {
        event.preventDefault();
        if (!model.pending) props.onClose();
      }}
    >
      <header class="gh-dialog-head">
        <h2 id={titleId} class="gh-dialog-title">
          {label()}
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
          <div id={subjectId}>
            <p class="font-semibold">
              {request.name} · @{request.username} · #{request.id}
            </p>
            <p class="mt-1">
              {t(props.approve ? 'team.confirmApprove' : 'team.confirmDeny', {
                path: props.target.fullPath,
              })}
            </p>
            <p class="gh-hint mt-1">{props.connection.gitlabUrl}</p>
          </div>
          {props.approve && (
            <>
              <label class="gh-field">
                {t('team.role')}
                <select
                  class="gh-input"
                  name="access_level"
                  required
                  disabled={model.pending}
                  value={model.role || ''}
                  onChange={(event) =>
                    model.setRole(Number(event.currentTarget.value))
                  }
                >
                  <option value="" disabled>
                    {t('team.chooseRole')}
                  </option>
                  <For each={model.roles}>
                    {(level) => (
                      <option value={level}>
                        {roleName(level)}
                        {level === 5 && ' · Premium / Ultimate'}
                      </option>
                    )}
                  </For>
                </select>
              </label>
              {model.role === 50 && (
                <p role="status" class="gh-hint text-[var(--color-danger-fg)]">
                  {t('team.ownerAccess')}
                </p>
              )}
            </>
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
            onClick={props.onClose}
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            class={
              props.approve ? 'gh-btn gh-btn-primary' : 'gh-btn gh-btn-danger'
            }
            disabled={!model.canSubmit}
          >
            {model.pending ? t('common.loading') : label()}
          </button>
        </footer>
      </form>
    </GlassDialog>
  );
});
