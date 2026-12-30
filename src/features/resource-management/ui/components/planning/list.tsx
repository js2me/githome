import { useViewModel } from 'mobx-view-model-solid';
import { For, type JSX, Show } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';
import type { BadgesVM } from '../../../badges/model/vm';
import type { LabelsVM } from '../../../labels/model/vm';
import type { MilestonesVM } from '../../../milestones/model/vm';

export function PlanningList<K extends string>(props: {
  kind: 'label' | 'milestone' | 'badge';
  options: readonly K[];
  label: (key: K) => MessageKey;
  children: JSX.Element;
}) {
  const model = useViewModel<LabelsVM | MilestonesVM | BadgesVM>();
  const total = () => model.report?.items.length ?? 0;
  const prefix = (
    {
      label: 'resourceLabels',
      milestone: 'milestones',
      badge: 'badges',
    } as const
  )[props.kind];
  return (
    <div class="plan-list">
      <div class="plan-toolbar">
        <input
          type="search"
          name={`${props.kind}-search`}
          class="gh-input"
          placeholder={t(
            props.kind === 'badge' ? 'badges.search' : 'resourceLabels.search',
          )}
          aria-label={t(
            props.kind === 'badge' ? 'badges.search' : 'resourceLabels.search',
          )}
          autocomplete="off"
          value={model.query}
          onInput={(event) => model.search(event.currentTarget.value)}
        />
        <select
          class="gh-input"
          aria-label={t(`${prefix}.filter`)}
          name={`${props.kind}-filter`}
          onChange={(event) => model.filterBy(event.currentTarget.value)}
        >
          <For each={props.options}>
            {(filter) => (
              <option value={filter} selected={model.filter === filter}>
                {t(props.label(filter))}
              </option>
            )}
          </For>
        </select>
        <output class="gh-hint tabular-nums" aria-live="polite">
          {model.results.length} / {total()}
        </output>
      </div>
      <div class="plan-results">
        <Show
          when={model.results.length}
          fallback={
            <div class="gh-hint flex flex-wrap items-center justify-center gap-2 py-8">
              {t(`${prefix}.${total() ? 'noMatch' : 'empty'}`)}
              {total() > 0 && (
                <button
                  type="button"
                  class="gh-btn gh-btn-sm"
                  onClick={() => model.search('', 'all')}
                >
                  {t('resourceLabels.clear')}
                </button>
              )}
            </div>
          }
        >
          {props.children}
        </Show>
        <Show when={model.limit < model.results.length}>
          <button type="button" class="gh-btn mt-2 w-full" onClick={model.more}>
            {t('resourceLabels.more')}
          </button>
        </Show>
      </div>
    </div>
  );
}
