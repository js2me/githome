import type { GitLabApprovalRule } from '@/shared/api/gitlab/data-contracts';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { Check, ChevronDown, Funnel } from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';

const focusTrigger = (element: HTMLElement) =>
  element
    .closest('.mr-approval-filter')
    ?.querySelector<HTMLButtonElement>('[data-rule-trigger]')
    ?.focus({
      preventScroll: true,
    });
const focusSelectedRule = (menu: HTMLUListElement | null) =>
  menu?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
const menuKeys = ['ArrowUp', 'ArrowDown', 'Home', 'End'];
const approvalCount = (rule: GitLabApprovalRule) => {
  const approved = rule.approved_by?.length ?? 0;
  const required = rule.approvals_required;
  return {
    short: t('review.approvalProgress', {
      approved,
      required,
    }),
    full: t('mrMetadata.approvalProgress', {
      approvals: approved,
      required,
    }),
    met: approved >= required,
  };
};
const badgeClass =
  'shrink-0 rounded-md bg-[var(--glass-hover)] px-1.5 py-0.5 text-fg-muted tabular-nums';
export const ApprovalRuleFilter = ({ model }: { model: MrMetadataEditor }) => {
  return (
    <>
      {(() => {
        if (!model.approvalRules.length) return null;
        const rule = model.selectedRule;
        const label = t('mrMetadata.approvalRule');
        const all = t('mrMetadata.allReviewers');
        const currentLabel = rule?.name ?? all;
        const currentCount = rule && approvalCount(rule);
        const options = [
          {
            id: '',
            name: all,
            count: null,
          },
          ...model.approvalRules.map((item) => ({
            id: String(item.id),
            name: item.name,
            count: approvalCount(item),
          })),
        ];
        return (
          <div
            class="relative z-10 mr-approval-filter"
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || !model.rulePickerOpen) return;
              event.preventDefault();
              model.closeRulePicker();
              focusTrigger(event.currentTarget);
            }}
          >
            <Popup
              isOpen={model.rulePickerOpen}
              onClose={model.closeRulePicker}
            >
              <Popup.Trigger>
                {(ref) => (
                  <button
                    ref={(element) => bindElement(element, () => ref)}
                    type="button"
                    data-rule-trigger
                    aria-label={[label, currentLabel, currentCount?.full]
                      .filter(Boolean)
                      .join(' — ')}
                    aria-expanded={model.rulePickerOpen}
                    aria-haspopup="dialog"
                    title={currentLabel}
                    class={cn(
                      'glass-control flex min-h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-xs',
                      (rule || model.rulePickerOpen) &&
                        'bg-[var(--glass-selected)]',
                    )}
                    onClick={model.toggleRulePicker}
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowDown' || model.rulePickerOpen)
                        return;
                      event.preventDefault();
                      model.toggleRulePicker();
                    }}
                  >
                    <Funnel
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-fg-muted"
                    />
                    <span class="min-w-0 flex-1 truncate">{currentLabel}</span>
                    {currentCount && (
                      <span aria-hidden="true" class={badgeClass}>
                        {currentCount.short}
                      </span>
                    )}
                    <ChevronDown
                      aria-hidden="true"
                      className={cn(
                        'size-3 shrink-0 text-fg-muted',
                        model.rulePickerOpen && 'rotate-180',
                      )}
                    />
                  </button>
                )}
              </Popup.Trigger>
              <Popup.Panel
                ariaLabel={label}
                className="start-0 mr-approval-menu w-full"
              >
                <ul
                  class="grid max-h-[min(10rem,22dvh)] gap-0.5 overflow-y-auto overscroll-contain p-1"
                  ref={(element) =>
                    bindElement(element, () => focusSelectedRule)
                  }
                  onKeyDown={(event) => {
                    if (
                      !menuKeys.includes(event.key) ||
                      !(event.target instanceof HTMLButtonElement)
                    )
                      return;
                    const buttons = Array.from(
                      event.currentTarget.querySelectorAll('button'),
                    );
                    const index = buttons.indexOf(event.target);
                    if (index < 0) return;
                    event.preventDefault();
                    if (event.key === 'Home') buttons[0]?.focus();
                    else if (event.key === 'End') buttons.at(-1)?.focus();
                    else
                      buttons[
                        index + (event.key === 'ArrowUp' ? -1 : 1)
                      ]?.focus();
                  }}
                >
                  {options.map((item) => {
                    const selected = item.id === String(rule?.id ?? '');
                    return (
                      <li class="min-w-0">
                        <button
                          type="button"
                          aria-pressed={selected}
                          aria-label={
                            item.count
                              ? `${item.name} — ${item.count.full}`
                              : undefined
                          }
                          class={cn(
                            'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--glass-hover)]',
                            selected &&
                              'bg-[var(--glass-selected)] text-[var(--glass-accent)]',
                          )}
                          onClick={(event) => {
                            model.selectRule(item.id);
                            focusTrigger(event.currentTarget);
                          }}
                        >
                          <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
                            {item.name}
                          </span>
                          {item.count && (
                            <span
                              aria-hidden="true"
                              class={cn(
                                badgeClass,
                                item.count.met &&
                                  'font-semibold text-[var(--glass-accent)]',
                              )}
                            >
                              {item.count.short}
                            </span>
                          )}
                          <span
                            aria-hidden="true"
                            class="grid size-3.5 shrink-0 place-items-center"
                          >
                            {selected && <Check className="size-3.5" />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Popup.Panel>
            </Popup>
          </div>
        );
      })()}
    </>
  );
};
