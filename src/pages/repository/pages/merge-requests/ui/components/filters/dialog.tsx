import { useViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createSignal,
  createUniqueId,
  For,
  Show,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { toggleChoice } from '@/features/manage-merge-request/model/picker';
import {
  type MergeRequestFilters,
  mergeRequestOrder,
  readMergeRequestFilters,
} from '@/shared/lib/gitlab/merge-request-filters';
import {
  advancedFields,
  type Presence,
  presence,
} from '@/shared/lib/gitlab/merge-request-list/advanced';
import { t } from '@/shared/lib/i18n';
import {
  BarsAscendingAlignLeftArrowUp,
  BarsDescendingAlignLeftArrowDown,
  Funnel,
  Xmark,
} from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import {
  type FilterPanel,
  filterPanel,
  filterPanels,
  validateFilters,
} from '../../../model/filters/advanced';
import { MergeRequestsPageVM } from '../../../model/vm';
import { DateRanges } from './advanced/date-ranges';
import { Exclusions } from './advanced/exclusions';
import { PeopleAndSearch } from './advanced/people-and-search';
import { FilterField } from './field';
import './advanced/advanced.css';

const fields = [
  ['reviewer', 'mrFilters.reviewer', 'mrMetadata.searchUsers'],
  ['assignee', 'review.assignee', 'mrMetadata.searchUsers'],
  ['source_branch', 'review.mergeSourceBranch', 'mrFilters.branch'],
  ['target_branch', 'review.mergeTargetBranch', 'mrFilters.branch'],
  ['milestone', 'issues.milestone', 'mrManage.findMilestone'],
] as const;

export function FilterDialog(props: { onClose: () => void }) {
  const model = useViewModel(MergeRequestsPageVM);
  const list = model.mrList;
  if (!list) return null;
  const projectId = model.projectId;
  const groupId = model.groupId;
  const connection = model.globals.stores.settings.activeConnection;
  createEffect(() => {
    if (
      projectId !== model.projectId ||
      groupId !== model.groupId ||
      connection !== model.globals.stores.settings.activeConnection
    )
      props.onClose();
  });
  const [filters, setFilters] = createSignal(list.filters);
  const [label, setLabel] = createSignal('');
  const [panel, setPanel] = createSignal<FilterPanel>('basic');
  const [submitted, setSubmitted] = createSignal(false);
  const title = createUniqueId();
  const patch = (changes: Partial<MergeRequestFilters>) =>
    setFilters((previous) => ({ ...previous, ...changes }));
  const changePanel = (value: FilterPanel) => {
    setPanel(value);
    dialog.querySelector('.gh-dialog-body')?.scrollTo(0, 0);
  };
  const validation = () => validateFilters(filters());
  const labelsMode = () =>
    filters().labels.length === 1 ? presence(filters().labels[0]) : undefined;
  const activeCount = (value: FilterPanel) =>
    advancedFields.filter(
      (field) => filterPanel(field) === value && !!filters()[field],
    ).length;
  const ascending = () => filters().sort === 'asc';
  const direction = () =>
    t(
      ascending()
        ? 'environments.sortAscending'
        : 'environments.sortDescending',
    );
  let dialog!: HTMLDialogElement;
  const open = (element: HTMLDialogElement | null) => {
    if (!element) return;
    dialog = element;
    element.showModal();
    if (!window.matchMedia('(pointer:coarse)').matches)
      element
        .querySelector<HTMLInputElement>('input[name="reviewer"]')
        ?.focus({ preventScroll: true });
  };
  return (
    <Portal>
      <GlassDialog
        ref={open}
        className="gh-dialog mr-list-filters"
        aria-labelledby={title}
        onClose={props.onClose}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(true);
            const error = validation();
            if (error) {
              changePanel(error.panel);
              return;
            }
            const labels = [
              ...filters().labels,
              ...label()
                .split(',')
                .map((name) => name.trim())
                .filter(Boolean),
            ];
            list.applyFilters({ ...filters(), labels: [...new Set(labels)] });
            dialog.close();
          }}
        >
          <header class="gh-dialog-head">
            <h2 id={title} class="gh-dialog-title flex items-center gap-2">
              <Funnel
                className="size-5 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
              {t('mrFilters.heading')}
            </h2>
            <button
              class="gh-btn gh-btn-icon gh-btn-quiet"
              type="button"
              aria-label={t('common.close')}
              onClick={() => dialog.close()}
            >
              <Xmark aria-hidden="true" />
            </button>
          </header>
          <div
            class="mr-filter-panels"
            role="group"
            aria-label={t('mrFilters.heading')}
          >
            <For each={filterPanels}>
              {(value) => (
                <button
                  type="button"
                  data-filter-panel={value}
                  aria-pressed={panel() === value}
                  onClick={() => changePanel(value)}
                >
                  {t(`mrExtra.${value}`)}
                  <Show when={value !== 'basic' && activeCount(value)}>
                    <span class="ms-1 tabular-nums">{activeCount(value)}</span>
                  </Show>
                </button>
              )}
            </For>
          </div>
          <div class="gh-dialog-body grid min-h-0 grid-cols-1 gap-3 overflow-y-auto overscroll-contain min-[550px]:grid-cols-2 min-[550px]:gap-4">
            <Show when={panel() === 'basic'}>
              <For each={fields}>
                {([name, labelKey, placeholder]) => {
                  const id =
                    name === 'reviewer' || name === 'assignee'
                      ? (`${name}_id` as const)
                      : undefined;
                  const selectMode = (value: Presence) =>
                    patch(id ? { [name]: '', [id]: value } : { [name]: value });
                  return (
                    <FilterField
                      name={name}
                      multiple={name === 'assignee' && !(id && filters()[id])}
                      label={t(labelKey)}
                      placeholder={t(placeholder)}
                      value={
                        id && filters()[id]
                          ? `#${filters()[id]}`
                          : filters()[name]
                      }
                      presence={
                        id
                          ? presence(filters()[id])
                          : name === 'milestone'
                            ? presence(filters().milestone)
                            : undefined
                      }
                      onPresence={
                        id || name === 'milestone' ? selectMode : undefined
                      }
                      onChange={(value) =>
                        patch(
                          id ? { [name]: value, [id]: '' } : { [name]: value },
                        )
                      }
                    />
                  );
                }}
              </For>
              <FilterField
                name="labels"
                label={t('issues.labels')}
                placeholder={t('mrFilters.findLabels')}
                value={label()}
                onChange={(value) => {
                  if (labelsMode()) patch({ labels: [] });
                  setLabel(value);
                }}
                labels={labelsMode() ? [] : filters().labels}
                presence={labelsMode()}
                onPresence={(value) => {
                  setLabel('');
                  patch({ labels: [value] });
                }}
                toggleLabel={(value) =>
                  patch({
                    labels: toggleChoice(
                      labelsMode() ? [] : filters().labels,
                      value,
                      true,
                    ),
                  })
                }
              />
              <label class="gh-field">
                {t('mrFilters.draft')}
                <select
                  class="gh-input"
                  name="draft"
                  value={filters().draft}
                  onChange={({ currentTarget }) =>
                    patch({
                      draft:
                        currentTarget.value as MergeRequestFilters['draft'],
                    })
                  }
                >
                  <option value="">{t('issues.state.all')}</option>
                  <option value="true">{t('mrFilters.drafts')}</option>
                  <option value="false">{t('mrFilters.ready')}</option>
                </select>
              </label>
              <div class="gh-field">
                <label for={`${title}-order`}>{t('analytics.sortBy')}</label>
                <div class="flex min-w-0 gap-1.5">
                  <select
                    id={`${title}-order`}
                    name="order_by"
                    class="gh-input"
                    value={filters().order_by}
                    onChange={({ currentTarget }) =>
                      patch({
                        order_by:
                          currentTarget.value as MergeRequestFilters['order_by'],
                      })
                    }
                  >
                    <For each={mergeRequestOrder}>
                      {(order) => (
                        <option value={order}>{t(`mrFilters.${order}`)}</option>
                      )}
                    </For>
                  </select>
                  <button
                    class="gh-btn gh-btn-icon"
                    type="button"
                    name="sort"
                    title={direction()}
                    aria-label={direction()}
                    onClick={() =>
                      patch({ sort: ascending() ? 'desc' : 'asc' })
                    }
                  >
                    {ascending() ? (
                      <BarsAscendingAlignLeftArrowUp />
                    ) : (
                      <BarsDescendingAlignLeftArrowDown />
                    )}
                  </button>
                </div>
              </div>
            </Show>
            <Show when={panel() === 'more'}>
              <PeopleAndSearch
                filters={filters()}
                patch={patch}
                mine={list.activeFilter.id === 'mine'}
                group={!!groupId}
              />
            </Show>
            <Show when={panel() === 'dates'}>
              <DateRanges filters={filters()} patch={patch} />
            </Show>
            <Show when={panel() === 'exclude'}>
              <Exclusions filters={filters()} patch={patch} />
            </Show>
          </div>
          <Show when={submitted() && validation()} keyed>
            {(error) => (
              <p class="gh-error px-4 pb-2" role="alert">
                {t(error.message)}
              </p>
            )}
          </Show>
          <footer class="gh-dialog-foot">
            <button
              class="gh-btn gh-btn-quiet me-auto"
              type="button"
              onClick={() => {
                setFilters(readMergeRequestFilters());
                setLabel('');
                setSubmitted(false);
              }}
            >
              {t('mrFilters.reset')}
            </button>
            <button class="gh-btn gh-btn-primary" type="submit">
              {t('mrFilters.apply')}
            </button>
          </footer>
        </form>
      </GlassDialog>
    </Portal>
  );
}
