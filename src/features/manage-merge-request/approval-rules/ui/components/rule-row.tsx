import { useViewModel } from 'mobx-view-model-solid';
import type { Rule } from '@/shared/api/gitlab/endpoints/merge-requests/approval-rules/contracts';
import { t } from '@/shared/lib/i18n';
import {
  ChevronRight,
  CircleCheck,
  Lock,
  Pencil,
  TrashBin,
} from '@/shared/lib/solid/icons';
import { ruleLabel } from '../../model/label';
import { ApprovalRulesVM } from '../../model/vm';
import { People } from './people';

export function RuleRow(props: { rule: Rule }) {
  const model = useViewModel(ApprovalRulesVM);
  const rule = props.rule;
  const groups = rule.members.filter((item) => item.kind === 'group');
  return (
    <li class="min-w-0" data-approval-rule={rule.id}>
      <details
        class="approval-rule"
        open={model.access?.editable.length === 1 && model.editable(rule)}
      >
        <summary class="flex cursor-pointer items-center gap-2 py-3">
          <ChevronRight
            className="approval-toggle size-3.5 shrink-0 text-fg-muted"
            aria-hidden="true"
          />
          <div class="min-w-0 flex-1">
            <p class="font-medium">{rule.name}</p>
            <p class="gh-hint">{ruleLabel(rule)}</p>
          </div>
          {rule.hidden && (
            <Lock
              className="size-3.5 shrink-0 text-fg-muted"
              aria-label={t('approvalRules.hidden')}
            />
          )}
          <span
            class="flex shrink-0 items-center gap-1 font-medium text-xs tabular-nums"
            classList={{ 'text-[var(--glass-accent)]': rule.approved === true }}
          >
            {rule.approved === true && (
              <CircleCheck aria-hidden="true" className="size-4" />
            )}
            {rule.required ? `${rule.count} / ${rule.required}` : rule.count}
          </span>
        </summary>
        <div class="approval-details grid min-w-0 gap-3 pb-3">
          {rule.projectMinimum !== undefined && (
            <p class="gh-hint">
              {t('approvalRules.minimum', { count: rule.projectMinimum })}
            </p>
          )}
          {rule.invalid && (
            <p class="gh-hint">{t('approvalRules.insufficient')}</p>
          )}
          {rule.hidden ? (
            <p class="gh-hint">{t('approvalRules.hidden')}</p>
          ) : (
            <>
              {rule.by.length > 0 && (
                <People label={t('review.approvedBy')} items={rule.by} />
              )}
              {rule.eligible.length > 0 ? (
                <People
                  label={t('approvalRules.approvers')}
                  items={rule.eligible}
                />
              ) : (
                rule.kind !== 'any_approver' && (
                  <p class="gh-hint">{t('review.approvalHelpNoCandidates')}</p>
                )
              )}
              {groups.length > 0 && (
                <People label={t('approvalRules.groups')} items={groups} />
              )}
            </>
          )}
          {model.editable(rule) ? (
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="gh-btn gh-btn-sm"
                data-rule-edit
                onClick={() => model.open('edit', rule)}
              >
                <Pencil aria-hidden="true" />
                {t('approvalRules.edit')}
              </button>
              <button
                type="button"
                class="gh-btn gh-btn-sm gh-btn-quiet gh-btn-danger"
                data-rule-delete
                onClick={() => model.open('delete', rule)}
              >
                <TrashBin aria-hidden="true" />
                {t('approvalRules.remove')}
              </button>
            </div>
          ) : (
            (model.access ||
              !rule.editable ||
              !model.canManage ||
              model.blocked) && (
              <p class="gh-hint">{t('approvalRules.readOnly')}</p>
            )
          )}
        </div>
      </details>
    </li>
  );
}
