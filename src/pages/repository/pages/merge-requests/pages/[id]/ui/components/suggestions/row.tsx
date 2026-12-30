import { useViewModel } from 'mobx-view-model-solid';
import type { SuggestedChange } from '@/shared/api/gitlab/endpoints/merge-requests/suggestions/list';
import { t } from '@/shared/lib/i18n';
import { Check } from '@/shared/lib/solid/icons';
import { SuggestionDialogVM } from '../../../model/suggestions/dialog';

export function SuggestedChangeRow(props: { item: SuggestedChange }) {
  const model = useViewModel(SuggestionDialogVM);
  const item = props.item;
  const range =
    item.from_line === item.to_line
      ? item.from_line
      : `${item.from_line}–${item.to_line}`;
  const selected = () => model.selection.selected.has(item.id);
  const applied = () => item.applied || (model.committed && selected());
  const eligible = () => model.selection.available.has(item.id);
  return (
    <li
      class="rounded-lg border border-border-default data-[selected=true]:border-[var(--glass-accent)]"
      data-selected={selected()}
    >
      <label class="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-t-lg bg-canvas-subtle px-3 py-2 text-xs has-[:enabled]:cursor-pointer max-sm:min-h-11 [@media(pointer:coarse)]:min-h-11">
        <input
          type="checkbox"
          class="size-4 shrink-0 accent-brand"
          data-testid={`mr-suggestion-${item.id}`}
          disabled={model.locked || !eligible()}
          checked={selected()}
          onChange={(event) =>
            model.selection.toggle(item, event.currentTarget.checked)
          }
        />
        <bdi class="min-w-0 flex-[1_1_10rem] whitespace-pre-wrap font-medium font-mono [overflow-wrap:anywhere]">
          {item.path}:{range}
        </bdi>
        <span class="text-fg-muted [overflow-wrap:anywhere]">
          {item.author.username ? `@${item.author.username}` : item.author.name}
        </span>
        {applied() ? (
          <span class="flex items-center gap-1 text-[var(--color-success-fg)]">
            <Check className="size-3" aria-hidden="true" />
            {t('suggestions.applied')}
          </span>
        ) : (
          !eligible() && (
            <span class="text-fg-muted">{t('suggestions.unavailable')}</span>
          )
        )}
      </label>
      <div class="max-h-[min(50dvh,24rem)] overflow-auto rounded-b-lg border-border-subtle border-t font-mono text-[13px] text-[var(--diff-code-text)] leading-5">
        {item.from_content && (
          <div class="flex gap-2 bg-[var(--diff-line-removed)] px-3 py-1">
            <span
              aria-hidden="true"
              class="select-none font-semibold text-[var(--diff-prefix-removed)]"
            >
              −
            </span>
            <span class="sr-only">{t('suggestions.before')}</span>
            <code
              class="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] [tab-size:4]"
              dir="ltr"
            >
              {item.from_content}
            </code>
          </div>
        )}
        {item.to_content && (
          <div class="flex gap-2 bg-[var(--diff-line-added)] px-3 py-1">
            <span
              aria-hidden="true"
              class="select-none font-semibold text-[var(--diff-prefix-added)]"
            >
              +
            </span>
            <span class="sr-only">{t('suggestions.after')}</span>
            <code
              class="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] [tab-size:4]"
              dir="ltr"
            >
              {item.to_content}
            </code>
          </div>
        )}
      </div>
    </li>
  );
}
