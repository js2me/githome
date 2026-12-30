import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For } from 'solid-js';
import type {
  IssueFilters,
  IssueType,
} from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import { Magnifier, Plus, Sliders } from '@/shared/lib/solid/icons';
import { IssueListFiltersVM } from '../../model/list/issue-list-filters';

const filterFields = [
  ['labels', 'issues.labels'],
  ['assignee_username', 'review.assignee'],
  ['author_username', 'issues.author'],
  ['milestone', 'issues.milestone'],
] as const;

const orderFields: IssueFilters['order_by'][] = [
  'created_at',
  'updated_at',
  'due_date',
];
export const IssueListFilters = withPropsViewModel(
  IssueListFiltersVM,
  (props) => {
    const model = props.model;
    const fieldsId = createUniqueId();
    return (
      <div class="issue-board-filters">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            props.onChange({
              ...model.draft,
              state: props.filters.state,
              search: model.draft.search?.trim() || undefined,
              labels: model.draft.labels?.trim() || undefined,
              assignee_username:
                model.draft.assignee_username?.trim().replace(/^@/, '') ||
                undefined,
              author_username:
                model.draft.author_username?.trim().replace(/^@/, '') ||
                undefined,
              milestone: model.draft.milestone?.trim() || undefined,
            });
          }}
        >
          <div class="flex flex-wrap items-center gap-2">
            <div class="issue-board-search">
              <Magnifier
                className="issue-search-icon size-4"
                aria-hidden="true"
              />
              <input
                type="search"
                class="glass-input issue-input w-full pl-9"
                aria-label={t('issues.search')}
                placeholder={t('issues.search')}
                value={model.draft.search ?? ''}
                onInput={(event) =>
                  model.setDraft({
                    ...model.draft,
                    search: event.target.value,
                  })
                }
              />
              <button type="submit" class="glass-control issue-button">
                {t('issues.applyFilters')}
              </button>
            </div>
            <div class="ms-auto flex max-w-full flex-wrap justify-end gap-2">
              <button
                type="button"
                class="glass-control issue-button issue-board-filter-toggle"
                aria-controls={fieldsId}
                aria-expanded={model.expanded}
                onClick={model.toggleExpanded}
              >
                <Sliders className="size-4" aria-hidden="true" />
                <span class="max-[575px]:sr-only">{t('issues.filters')}</span>
              </button>
              {props.onCreate && (
                <button
                  type="button"
                  class="glass-primary issue-primary gap-1.5"
                  onClick={props.onCreate}
                >
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                  {t('issues.create')}
                </button>
              )}
            </div>
          </div>
          <div
            id={fieldsId}
            class={
              model.expanded
                ? 'issue-board-filter-fields grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7'
                : 'hidden'
            }
          >
            <label class="issue-field">
              {t('issues.type')}
              <select
                class="glass-input issue-input"
                name="issue_type"
                value={model.draft.issue_type ?? ''}
                onChange={(event) =>
                  model.setDraft({
                    ...model.draft,
                    issue_type: (event.currentTarget.value || undefined) as
                      | IssueType
                      | undefined,
                  })
                }
              >
                <option value="">{t('issues.anyType')}</option>
                <For each={['issue', 'task', 'incident', 'test_case'] as const}>
                  {(type) => (
                    <option value={type}>{t(`issues.type.${type}`)}</option>
                  )}
                </For>
              </select>
            </label>
            <For each={filterFields}>
              {([field, label]) => (
                <label class="issue-field">
                  {t(label)}
                  <input
                    class="glass-input issue-input"
                    value={model.draft[field] ?? ''}
                    onInput={(event) =>
                      model.setDraft({
                        ...model.draft,
                        [field]: event.target.value,
                      })
                    }
                  />
                </label>
              )}
            </For>
            <label class="issue-field">
              {t('issues.orderBy')}
              <select
                class="glass-input issue-input"
                value={model.draft.order_by}
                onChange={(event) =>
                  model.setDraft({
                    ...model.draft,
                    order_by: event.target.value as IssueFilters['order_by'],
                  })
                }
              >
                <For each={orderFields}>
                  {(value) => (
                    <option value={value}>{t(`issues.order.${value}`)}</option>
                  )}
                </For>
              </select>
            </label>
            <label class="issue-field">
              {t('issues.direction')}
              <select
                class="glass-input issue-input"
                value={model.draft.sort}
                onChange={(event) =>
                  model.setDraft({
                    ...model.draft,
                    sort: event.target.value as IssueFilters['sort'],
                  })
                }
              >
                <option value="desc">{t('issues.desc')}</option>
                <option value="asc">{t('issues.asc')}</option>
              </select>
            </label>
          </div>
        </form>
      </div>
    );
  },
);
