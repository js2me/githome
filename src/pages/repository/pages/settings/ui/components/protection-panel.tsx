import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { ArrowsRotateRight, Plus, ShieldCheck } from '@/shared/lib/solid/icons';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { SettingsVM } from '../../model/vm';
import { RuleEditor } from './rule-editor';
import { RuleList } from './rule-list';
import { SectionTabs } from './section-tabs';
export const ProtectionPanel = withPropsViewModel(SettingsVM, ({ model }) => {
  return (
    <section
      class="w-full min-w-0 space-y-4 text-sm"
      aria-label={t('protection.features')}
    >
      <header class="flex min-h-[38px] flex-wrap items-center justify-between gap-2">
        <SectionTabs model={model.parentViewModel} />
        <h2 class="flex flex-wrap items-center gap-2 font-semibold text-base">
          {model.draft && (
            <ShieldCheck
              className="size-5 text-[var(--glass-accent)]"
              aria-hidden="true"
            />
          )}
          <span class="sr-only">{t('protection.title')}</span>
          {model.draft ? (
            <span class="font-normal text-fg-muted text-sm">
              / {t(model.original ? 'team.edit' : 'protection.new')}
            </span>
          ) : (
            model.project && (
              <span class="rounded-md bg-[var(--glass-hover)] px-2 text-fg-muted text-xs">
                {model.rules.length}
              </span>
            )
          )}
        </h2>
        {!model.draft && (
          <div class="ms-auto flex max-w-full gap-2">
            <button
              type="button"
              class="glass-control grid size-[38px] shrink-0 place-items-center rounded-lg"
              aria-label={t('protection.refresh')}
              title={t('protection.refresh')}
              disabled={model.busy}
              onClick={model.reload}
            >
              <ArrowsRotateRight aria-hidden="true" />
            </button>
            {model.canEdit && (
              <button
                type="button"
                class="glass-primary inline-flex min-w-0 items-center justify-center gap-2 rounded-lg px-3 py-2 font-medium"
                disabled={model.busy}
                onClick={() => void model.edit()}
              >
                <Plus className="size-4 shrink-0" aria-hidden="true" />
                <span class="wrap-anywhere">{t('protection.add')}</span>
              </button>
            )}
          </div>
        )}
      </header>
      {!model.draft && (
        <div class="flex flex-wrap gap-2">
          <input
            type="search"
            class="glass-input min-w-48 flex-1 rounded-lg px-3 py-2"
            aria-label={t('protection.findRule')}
            placeholder={t('protection.findRule')}
            value={model.ruleQuery}
            onInput={(event) => model.setRuleQuery(event.currentTarget.value)}
          />
          <select
            class="glass-input max-w-full rounded-lg px-3 py-2 max-sm:flex-1"
            aria-label={t('team.source')}
            value={model.source}
            onChange={(event) => model.setSource(event.currentTarget.value)}
          >
            <option value="">{t('protection.allRules')}</option>
            <option value="project">{t('protection.projectRules')}</option>
            <option value="group">{t('protection.inherited')}</option>
          </select>
        </div>
      )}
      {model.error && <StatusMessage error>{model.error}</StatusMessage>}
      {model.busy && (
        <p role="status" class="text-fg-muted">
          {t('common.loading')}
        </p>
      )}
      {model.project && !model.canEdit && (
        <StatusMessage>{t('protection.readonly')}</StatusMessage>
      )}
      {(model.draft || model.project) && (
        <div class="glass-panel min-w-0 rounded-xl">
          {model.draft ? (
            <RuleEditor model={model} />
          ) : (
            <RuleList model={model} />
          )}
        </div>
      )}
    </section>
  );
});
