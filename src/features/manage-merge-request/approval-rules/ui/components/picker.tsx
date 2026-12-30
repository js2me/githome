import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Check, Person, Persons, Plus, Xmark } from '@/shared/lib/solid/icons';
import { ApprovalRulesVM } from '../../model/vm';

export function Picker() {
  const model = useViewModel(ApprovalRulesVM);
  const { search } = model;
  const find = (value: string) => search.find(model.access, search.kind, value);
  return (
    <section
      class="grid min-w-0 gap-2"
      aria-label={t('approvalRules.approvers')}
    >
      <div class="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h3 class="font-medium">
          {t('approvalRules.approvers')} · {model.members.length}
        </h3>
        <div class="inline-flex max-w-full rounded-lg bg-canvas-muted p-1">
          <For each={['user', 'group'] as const}>
            {(kind) => (
              <button
                type="button"
                class="gh-btn gh-btn-sm"
                classList={{ 'gh-btn-quiet': search.kind !== kind }}
                data-rule-kind={kind}
                aria-pressed={search.kind === kind}
                onClick={() => search.find(model.access, kind, search.query)}
              >
                {t(
                  kind === 'group'
                    ? 'approvalRules.groups'
                    : 'approvalRules.members',
                )}
              </button>
            )}
          </For>
        </div>
      </div>
      <ul class="approval-people flex min-w-0 flex-wrap gap-1">
        <For each={model.members}>
          {(item) => (
            <li class="min-w-0">
              <button
                type="button"
                class="gh-btn gh-btn-sm max-w-full"
                data-approver={`${item.kind}-${item.id}`}
                aria-label={t('approvalRules.removeMember', {
                  name: item.path,
                })}
                onClick={() => model.toggle(item)}
              >
                {item.kind === 'group' ? (
                  <Persons aria-hidden="true" />
                ) : (
                  <Person aria-hidden="true" />
                )}
                <span class="min-w-0">@{item.path}</span>
                <Xmark aria-hidden="true" />
              </button>
            </li>
          )}
        </For>
      </ul>
      <input
        class="gh-input"
        type="search"
        name="approver"
        autocomplete="off"
        aria-label={t(
          search.kind === 'group'
            ? 'approvalRules.findGroup'
            : 'approvalRules.findUser',
        )}
        placeholder={t(
          search.kind === 'group'
            ? 'approvalRules.findGroup'
            : 'approvalRules.findUser',
        )}
        value={search.query}
        onInput={(event) => find(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault();
        }}
      />
      {search.query.trim() &&
        (search.busy || search.failed || !search.results.length ? (
          <p role="status" class="gh-hint">
            {t(
              search.failed
                ? 'approvalRules.searchFailed'
                : search.busy
                  ? 'common.loading'
                  : 'management.noResults',
            )}
          </p>
        ) : (
          <ul class="max-h-40 min-w-0 overflow-y-auto overscroll-contain rounded-lg border border-border-default">
            <For each={search.results}>
              {(item) => (
                <li>
                  <button
                    type="button"
                    data-approver-result={item.id}
                    class="flex min-h-9 w-full items-center justify-between gap-2 px-2 py-1 text-start text-sm hover:bg-canvas-muted"
                    aria-pressed={model.has(item)}
                    onClick={() => model.toggle(item)}
                  >
                    <span class="min-w-0">
                      {item.name} <span class="gh-hint">@{item.path}</span>
                    </span>
                    {model.has(item) ? (
                      <Check className="size-4 shrink-0 text-[var(--glass-accent)]" />
                    ) : (
                      <Plus className="size-4 shrink-0" />
                    )}
                  </button>
                </li>
              )}
            </For>
          </ul>
        ))}
      {model.members.some((item) => item.kind === 'group') && (
        <p class="gh-hint">{t('approvalRules.direct')}</p>
      )}
      {model.access?.restrictCommitters && (
        <p class="gh-hint">{t('approvalRules.committers')}</p>
      )}
    </section>
  );
}
