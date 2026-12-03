import { withPropsViewModel } from 'mobx-view-model-react';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { MemberDialogVM } from '../../model/member-dialog';
import { entryName, errorMessage, roleName } from '../../model/team';
import { MemberPicker } from './member-picker';

export const MemberDialog = withPropsViewModel(
  MemberDialogVM,
  ({ model, scope, action, excluded, onClose }) => {
    const { connection } = scope;
    const {
      entry,
      removal,
      invitation,
      role,
      expiration,
      target,
      unassign,
      error,
      pending,
      bindDialog,
      roles,
      submit,
      setRole,
      setExpiration,
      setTarget,
      setUnassign,
    } = model;
    const titleId = useId();
    const title = t(model.title);
    return (
      <GlassDialog
        ref={bindDialog}
        closeOnBackdrop={false}
        aria-labelledby={titleId}
        className="max-h-[90dvh] w-[min(30rem,calc(100%-2rem))] overflow-y-auto p-5"
        onCancel={(event) => {
          event.preventDefault();
          if (!model.pending) onClose();
        }}
      >
        <h2 id={titleId} className="mb-4 font-semibold text-lg">
          {title}
        </h2>
        <form
          className="grid gap-4 text-sm"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {removal && entry ? (
            <>
              <p>
                {t(invitation ? 'team.confirmRevoke' : 'team.confirmRemove', {
                  name: entryName(entry),
                })}
              </p>
              {!invitation && (
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={unassign}
                    disabled={pending}
                    onChange={(event) =>
                      setUnassign(event.currentTarget.checked)
                    }
                  />
                  {t('team.unassign')}
                </label>
              )}
            </>
          ) : (
            <>
              {!entry ? (
                <MemberPicker
                  connection={connection}
                  excluded={excluded}
                  disabled={pending}
                  onChange={setTarget}
                />
              ) : (
                <p className="font-medium">{entryName(entry)}</p>
              )}
              <label className="grid gap-1.5">
                {t('team.role')}
                <select
                  value={role}
                  disabled={pending}
                  className="glass-input rounded-lg px-3 py-2"
                  onChange={(event) =>
                    setRole(Number(event.currentTarget.value))
                  }
                >
                  {roles.map((level) => (
                    <option key={level} value={level}>
                      {roleName(level)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5">
                {t('team.expiration')}
                <input
                  className="glass-input rounded-lg px-3 py-2"
                  type="date"
                  value={expiration}
                  disabled={pending}
                  onChange={(event) => setExpiration(event.currentTarget.value)}
                />
              </label>
            </>
          )}
          {error != null && (
            <p
              role="alert"
              className="break-words text-red-600 dark:text-red-400"
            >
              {errorMessage(error)}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className="glass-control rounded-lg px-3 py-2"
              disabled={pending}
              onClick={onClose}
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className={
                removal
                  ? 'cursor-pointer rounded-lg bg-red-700 px-3 py-2 font-medium text-white hover:bg-red-800 disabled:opacity-50'
                  : 'glass-primary rounded-lg px-3 py-2 font-medium'
              }
              disabled={pending || (!entry && !target)}
            >
              {pending
                ? t('common.loading')
                : action.type === 'edit'
                  ? t('common.save')
                  : title}
            </button>
          </div>
        </form>
      </GlassDialog>
    );
  },
);
