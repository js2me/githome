import { ArrowsRotateRight, Plus } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { SettingsVM } from '../../model/vm';
import { RuleEditor } from './rule-editor';
import { RuleList } from './rule-list';

export const ProtectionPanel = withPropsViewModel(SettingsVM, ({ model }) => (
  <section className="mx-auto grid max-w-5xl gap-4 text-sm">
    <h2 className="font-semibold text-lg">{t('protection.features')}</h2>
    <div className="glass-panel min-w-0 space-y-4 rounded-xl p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="me-auto font-semibold text-base">
          {t('protection.title')}
        </h3>
        {!model.draft && (
          <>
            <button
              type="button"
              className="glass-control rounded-lg p-2"
              aria-label={t('protection.refresh')}
              disabled={model.busy}
              onClick={model.reload}
            >
              <ArrowsRotateRight />
            </button>
            {model.canEdit && (
              <button
                type="button"
                className="glass-primary inline-flex items-center gap-2 rounded-lg px-3 py-2"
                disabled={model.busy}
                onClick={() => void model.edit()}
              >
                <Plus />
                {t('protection.add')}
              </button>
            )}
          </>
        )}
      </div>
      {model.error && (
        <p role="alert" className="break-words text-[var(--color-danger-fg)]">
          {model.error}
        </p>
      )}
      {model.busy && <p role="status">{t('common.loading')}</p>}
      {model.project && !model.canEdit && (
        <p className="text-fg-muted">{t('protection.readonly')}</p>
      )}
      {model.draft ? (
        <RuleEditor model={model} />
      ) : (
        model.project && <RuleList model={model} />
      )}
    </div>
  </section>
));
