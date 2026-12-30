import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Gear, Plus } from '@/shared/lib/solid/icons';
import { ApprovalRulesVM } from '../../model/vm';
import { People } from './people';
import { RuleRow } from './rule-row';

export function Overview() {
  const model = useViewModel(ApprovalRulesVM);
  return (
    <Show when={model.report} keyed>
      {(report) => (
        <>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              {report.left != null && report.required != null ? (
                <p class="font-semibold">
                  {t('approvalRules.summary', {
                    total: report.required,
                    left: report.left,
                  })}
                </p>
              ) : (
                <p class="font-semibold">
                  {t('review.approvalsReceived')} · {report.approvedBy.length}
                </p>
              )}
              {report.approved != null && (
                <p class="gh-hint">
                  {t(
                    report.approved
                      ? 'approvalRules.satisfied'
                      : 'approvalRules.pending',
                  )}
                </p>
              )}
            </div>
            {model.canManage &&
              !model.blocked &&
              (!model.access ? (
                <button
                  class="gh-btn gh-btn-sm"
                  type="button"
                  data-rules-manage
                  disabled={model.loading || !model.online}
                  onClick={model.manage}
                >
                  <Gear aria-hidden="true" />
                  {t('approvalRules.manage')}
                </button>
              ) : (
                model.access.add && (
                  <button
                    class="gh-btn gh-btn-sm gh-btn-primary"
                    type="button"
                    data-rule-create
                    onClick={() => model.open('create')}
                  >
                    <Plus aria-hidden="true" />
                    {t('approvalRules.new')}
                  </button>
                )
              ))}
          </div>
          {report.approvedBy.length > 0 && (
            <People label={t('review.approvedBy')} items={report.approvedBy} />
          )}
          {!report.available || !report.licensed ? (
            <p role="status" class="gh-hint">
              {t('approvalRules.unavailable')}
            </p>
          ) : model.defaults ? (
            <p class="gh-hint">{t('approvalRules.defaults')}</p>
          ) : (
            model.access && (
              <p class="gh-hint">{t('approvalRules.restricted')}</p>
            )
          )}
          {report.rules.length > 0 ? (
            <ul class="min-w-0 divide-y divide-border-default border-border-default border-t">
              <For each={report.rules}>{(rule) => <RuleRow rule={rule} />}</For>
            </ul>
          ) : (
            report.available && (
              <p class="gh-hint">{t('approvalRules.empty')}</p>
            )
          )}
        </>
      )}
    </Show>
  );
}
