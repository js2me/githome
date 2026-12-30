import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { MemberDialogVM } from '../../model/member-dialog';
import { entryName, errorMessage, roleName } from '../../model/team';
import { MemberPicker } from './member-picker';
export const MemberDialog = withPropsViewModel(MemberDialogVM, (props) => {
  const model = props.model;
  const titleId = createUniqueId();
  const title = () => t(model.title);
  return (
    <GlassDialog
      ref={model.bindDialog}
      closeOnBackdrop={false}
      aria-labelledby={titleId}
      className="gh-dialog w-[30rem] open:flex open:flex-col"
      onCancel={(event) => {
        event.preventDefault();
        if (!model.pending) props.onClose();
      }}
    >
      <header class="gh-dialog-head">
        <h2 id={titleId} class="gh-dialog-title">
          {title()}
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
          {model.removal && model.entry ? (
            <>
              <p>
                {t(
                  model.invitation
                    ? 'team.confirmRevoke'
                    : 'team.confirmRemove',
                  {
                    name: entryName(model.entry),
                  },
                )}
              </p>
              {!model.invitation && 'projectId' in props.scope && (
                <label class="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={model.unassign}
                    disabled={model.pending}
                    onChange={(event) =>
                      model.setUnassign(event.currentTarget.checked)
                    }
                  />
                  {t('team.unassign')}
                </label>
              )}
            </>
          ) : (
            <>
              {!model.entry ? (
                <MemberPicker
                  group={'groupId' in props.scope}
                  connection={props.scope.connection}
                  excluded={props.excluded}
                  disabled={model.pending}
                  onChange={model.setTarget}
                />
              ) : (
                <p class="font-medium">{entryName(model.entry)}</p>
              )}
              <label class="gh-field">
                {t('team.role')}
                <select
                  value={model.role}
                  disabled={model.pending}
                  class="gh-input"
                  onChange={(event) =>
                    model.setRole(Number(event.currentTarget.value))
                  }
                >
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
              <label class="gh-field">
                {t('team.expiration')}
                <input
                  class="gh-input"
                  type="date"
                  value={model.expiration}
                  disabled={model.pending}
                  onInput={(event) =>
                    model.setExpiration(event.currentTarget.value)
                  }
                />
              </label>
            </>
          )}
          {model.error != null && (
            <p role="alert" class="gh-error">
              {errorMessage(model.error)}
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
              model.removal ? 'gh-btn gh-btn-danger' : 'gh-btn gh-btn-primary'
            }
            disabled={model.pending || (!model.entry && !model.target)}
          >
            {model.pending
              ? t('common.loading')
              : props.action.type === 'edit'
                ? t('common.save')
                : title()}
          </button>
        </footer>
      </form>
    </GlassDialog>
  );
});
