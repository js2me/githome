import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { overlaps } from '../../model/rules';
import type { SettingsVM } from '../../model/vm';
import { AccessPicker } from './access-picker';

export const RuleEditor = observer(({ model }: { model: SettingsVM }) => {
  const { draft, original, branches } = model;
  if (!draft) return null;
  return (
    <fieldset disabled={model.busy} className="min-w-0 space-y-4">
      {original ? (
        <h4 className="break-all font-semibold">{draft.name}</h4>
      ) : (
        <div className="grid gap-2">
          <input
            type="search"
            className="glass-input rounded-lg px-3 py-2"
            aria-label={t('protection.search')}
            placeholder={t('protection.search')}
            value={model.search}
            onChange={(e) => model.filter(e.currentTarget.value)}
          />
          {branches.error ? (
            <button
              type="button"
              className="glass-control rounded-lg p-2"
              onClick={() => void branches.refetch()}
            >
              {String(branches.error)} · {t('common.retry')}
            </button>
          ) : (
            <select
              aria-label={t('files.branch')}
              className="glass-input min-w-0 rounded-lg px-3 py-2"
              size={5}
              value={draft.name}
              onChange={(e) => model.change({ name: e.currentTarget.value })}
            >
              <option disabled value="">
                {branches.isLoading
                  ? t('common.loading')
                  : model.choices.length
                    ? t('protection.choose')
                    : t('mrMetadata.noMatches')}
              </option>
              {model.choices.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {overlaps(draft.name, model.rules) && (
        <p role="status" className="glass-control rounded-lg p-3">
          {t('protection.overlap')}
        </p>
      )}
      <p className="text-fg-muted">{t('protection.tier')}</p>
      <div className="grid gap-4 md:grid-cols-2">
        <AccessPicker
          model={model}
          field="merge_access_levels"
          title={t('protection.merge')}
        />
        <AccessPicker
          model={model}
          field="push_access_levels"
          title={t('protection.push')}
        />
      </div>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={draft.allow_force_push}
          onChange={(e) =>
            model.change({ allow_force_push: e.currentTarget.checked })
          }
        />
        {t('protection.force')}
      </label>
      <p className="text-fg-muted">{t('protection.pushHint')}</p>
      <div className="flex justify-end gap-2">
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
