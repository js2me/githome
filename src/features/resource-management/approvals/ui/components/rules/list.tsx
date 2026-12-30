import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Pencil, TrashBin } from '@/shared/lib/solid/icons';
import { approvers, branchTitle } from '../../../model/summary';
import { ApprovalSettingsVM } from '../../../model/vm';

export function Rules() {
  const model = useViewModel(ApprovalSettingsVM);
  const report = () => model.report!;
  return (
    <div class="grid min-w-0 gap-3">
      <Show
        when={report().rules}
        fallback={
          <p class="gh-hint">
            {t(
              report().rulesFailure === 'invalid'
                ? 'approvalRules.readFailed'
                : model.group
                  ? 'approvalDefaults.groupUnavailable'
                  : 'approvalDefaults.noRulesAccess',
            )}
          </p>
        }
      >
        {(rules) => (
          <>
            {model.group && (
              <p class="gh-hint">{t('approvalDefaults.experimental')}</p>
            )}
            {!model.ruleAccess && (
              <p class="gh-hint">{t('approvalDefaults.listLocked')}</p>
            )}
            <ul class="min-w-0 divide-y divide-border-subtle">
              <For
                each={rules()}
                fallback={
                  <li class="gh-hint py-3">{t('approvalDefaults.empty')}</li>
                }
              >
                {(item) => (
                  <li
                    class="grid min-w-0 gap-1 py-2.5 first:pt-0"
                    data-approval-id={item.id}
                  >
                    <div class="flex min-w-0 items-center gap-1">
                      <strong class="me-auto min-w-0 font-semibold">
                        {item.name}
                      </strong>
                      <Show when={item.editable && model.ruleAccess}>
                        <button
                          type="button"
                          class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
                          title={t('approvalRules.edit')}
                          data-rule-edit
                          aria-label={`${t('approvalRules.edit')} · ${item.name}`}
                          disabled={!model.writable}
                          onClick={() => model.start(item)}
                        >
                          <Pencil aria-hidden="true" />
                        </button>
                        {!model.group && (
                          <button
                            type="button"
                            class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
                            title={t('approvalRules.remove')}
                            data-rule-delete
                            aria-label={`${t('approvalRules.remove')} · ${item.name}`}
                            disabled={!model.writable}
                            onClick={() => model.start(item, true)}
                          >
                            <TrashBin
                              aria-hidden="true"
                              className="text-danger-fg"
                            />
                          </button>
                        )}
                      </Show>
                    </div>
                    <div class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px]">
                      <span class="font-medium text-[var(--glass-accent)]">
                        {item.required
                          ? t('approvalDefaults.count', {
                              count: item.required,
                            })
                          : t('approvalRules.optional')}
                      </span>
                      <span class="gh-hint">
                        {item.knownScope
                          ? branchTitle(item)
                          : t('approvalDefaults.scopeUnknown')}
                      </span>
                    </div>
                    {(item.hidden || item.any || item.members.length > 0) && (
                      <p class="gh-hint">
                        {item.hidden
                          ? t('approvalRules.hidden')
                          : approvers(item)}
                      </p>
                    )}
                    {!item.editable && !item.hidden && (
                      <p class="gh-hint">
                        {t(
                          item.inherited
                            ? 'approvalRules.project'
                            : item.kind === 'code_owner'
                              ? 'approvalRules.system'
                              : item.kind === 'report_approver'
                                ? 'approvalRules.policy'
                                : 'approvalRules.readOnly',
                        )}
                      </p>
                    )}
                    {item.editable &&
                      !item.any &&
                      item.eligible != null &&
                      item.eligible < item.required && (
                        <p class="gh-hint">{t('approvalRules.insufficient')}</p>
                      )}
                  </li>
                )}
              </For>
            </ul>
          </>
        )}
      </Show>
    </div>
  );
}
