import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { MemberDialogVM } from '../../model/member-dialog';
import { entryName, errorMessage, roleName } from '../../model/team';
import { MemberPicker } from './member-picker';
export const MemberDialog = withPropsViewModel(MemberDialogVM, (props) => {
  const model = props.model;
  const titleId = createUniqueId();
  const title = createMemo(() => t(model.title));
  return (
    <GlassDialog
      ref={model.bindDialog}
      closeOnBackdrop={false}
      aria-labelledby={titleId}
      className="max-h-[90dvh] w-[min(30rem,calc(100%-2rem))] overflow-y-auto p-5"
      onCancel={(event) => {
        event.preventDefault();
        if (!model.pending) props.onClose();
      }}
    >
      <h2 id={titleId} class="mb-4 font-semibold text-lg">
        {title()}
      </h2>
      <form
        class="grid gap-4 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          void model.submit();
        }}
      >
        {model.removal && model.entry ? (
          <>
            <p>
              {t(
                model.invitation ? 'team.confirmRevoke' : 'team.confirmRemove',
                {
                  name: entryName(model.entry),
                },
              )}
            </p>
            {!model.invitation && (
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
                connection={props.scope.connection}
                excluded={props.excluded}
                disabled={model.pending}
                onChange={model.setTarget}
              />
            ) : (
              <p class="font-medium">{entryName(model.entry)}</p>
            )}
            <label class="grid gap-1.5">
              {t('team.role')}
              <select
                value={model.role}
                disabled={model.pending}
                class="glass-input rounded-lg px-3 py-2"
                onChange={(event) =>
                  model.setRole(Number(event.currentTarget.value))
                }
              >
                {model.roles.map((level) => (
                  <option value={level}>{roleName(level)}</option>
                ))}
              </select>
            </label>
            <label class="grid gap-1.5">
              {t('team.expiration')}
              <input
                class="glass-input rounded-lg px-3 py-2"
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
          <p role="alert" class="break-words text-red-600 dark:text-red-400">
            {errorMessage(model.error)}
          </p>
        )}
        <div class="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            class="glass-control rounded-lg px-3 py-2"
            disabled={model.pending}
            onClick={props.onClose}
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            class={
              model.removal
                ? 'cursor-pointer rounded-lg bg-red-700 px-3 py-2 font-medium text-white hover:bg-red-800 disabled:opacity-50'
                : 'glass-primary rounded-lg px-3 py-2 font-medium'
            }
            disabled={model.pending || (!model.entry && !model.target)}
          >
            {model.pending
              ? t('common.loading')
              : props.action.type === 'edit'
                ? t('common.save')
                : title()}
          </button>
        </div>
      </form>
    </GlassDialog>
  );
});
