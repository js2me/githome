import { CircleInfo, CodeFork } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { overlaps } from '../../model/rules';
import type { SettingsVM } from '../../model/vm';
import { AccessPicker } from './access-picker';
import { BranchSelect } from './branch-select';

const row =
  'grid min-w-0 items-center gap-2 sm:grid-cols-[30%_minmax(0,1fr)] sm:gap-5';
export const RuleEditor = observer(({ model }: { model: SettingsVM }) => {
  const { draft, original } = model;
  if (!draft) return null;
  return (
    <fieldset disabled={model.busy} className="min-w-0">
      <div className="grid gap-5 px-4 py-5 sm:px-6">
        <div className={row}>
          <span className="font-medium" id="protected-branch-label">
            {t('files.branch')}
          </span>
          {original ? (
            <code className="flex items-center gap-2 break-all">
              <CodeFork aria-hidden className="shrink-0" />
              {draft.name}
            </code>
          ) : (
            <BranchSelect model={model} />
          )}
        </div>
        {overlaps(draft.name, model.rules) && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-lg bg-[var(--glass-hover)] p-3 text-sm"
          >
            <CircleInfo aria-hidden className="mt-0.5 shrink-0" />
            {t('protection.overlap')}
          </p>
        )}
        {(['merge_access_levels', 'push_access_levels'] as const).map(
          (field) => {
            const title = t(
              field === 'merge_access_levels'
                ? 'protection.merge'
                : 'protection.push',
            );
            return (
              <div className={row} key={field}>
                <span className="font-medium" id={field}>
                  {title}
                </span>
                <AccessPicker model={model} field={field} title={title} />
              </div>
            );
          },
        )}
        <label className="flex cursor-pointer items-center justify-between gap-3 sm:grid sm:grid-cols-[30%_1fr] sm:gap-5">
          <span className="font-medium">{t('protection.force')}</span>
          <input
            type="checkbox"
            role="switch"
            className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-fg-muted p-0.5 transition-colors before:block before:size-4 before:rounded-full before:bg-white before:transition-transform checked:bg-[var(--glass-accent)] checked:before:translate-x-4"
            checked={draft.allow_force_push}
            onChange={(e) =>
              model.change({ allow_force_push: e.currentTarget.checked })
            }
          />
        </label>
        <p className="flex gap-2 text-fg-muted text-xs leading-5">
          <CircleInfo aria-hidden className="mt-0.5 shrink-0" />
          <span>
            {t('protection.pushHint')} {t('protection.tier')}
          </span>
        </p>
      </div>
      <div className="flex justify-end gap-2 border-[var(--glass-border)] border-t px-4 py-3 sm:px-6">
        <button
          type="button"
          className="glass-control rounded-lg px-4 py-2"
          onClick={model.cancel}
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="glass-primary rounded-lg px-4 py-2 disabled:opacity-50"
          disabled={!model.valid}
          onClick={model.save}
        >
          {t('common.save')}
        </button>
      </div>
    </fieldset>
  );
});
