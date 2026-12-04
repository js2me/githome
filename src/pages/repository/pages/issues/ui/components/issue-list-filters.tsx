import { Magnifier, Plus, Sliders } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { useId } from 'react';
import type { IssueFilters } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import { IssueListFiltersVM } from '../../model/list/issue-list-filters';

const orderFields: IssueFilters['order_by'][] = [
  'created_at',
  'updated_at',
  'due_date',
];

export const IssueListFilters = withPropsViewModel(
  IssueListFiltersVM,
  ({ model, filters, onChange, onCreate }) => {
    const { draft, setDraft, expanded, toggleExpanded } = model;
    const fieldsId = useId();
    return (
      <div className="issue-board-filters">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onChange({
              ...draft,
              state: filters.state,
              search: draft.search?.trim() || undefined,
              labels: draft.labels?.trim() || undefined,
              assignee_username:
                draft.assignee_username?.trim().replace(/^@/, '') || undefined,
              author_username:
                draft.author_username?.trim().replace(/^@/, '') || undefined,
              milestone: draft.milestone?.trim() || undefined,
            });
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="issue-board-search">
              <Magnifier className="issue-search-icon size-4" aria-hidden />
              <input
                type="search"
                className="glass-input issue-input w-full pl-9"
                aria-label={t('issues.search')}
                placeholder={t('issues.search')}
                value={draft.search ?? ''}
                onChange={(event) =>
                  setDraft({ ...draft, search: event.target.value })
                }
              />
              <button type="submit" className="glass-control issue-button">
                {t('issues.applyFilters')}
              </button>
            </div>
            <div className="ms-auto flex max-w-full flex-wrap justify-end gap-2">
              <button
                type="button"
                className="glass-control issue-button issue-board-filter-toggle"
                aria-controls={fieldsId}
                aria-expanded={expanded}
                onClick={toggleExpanded}
              >
                <Sliders className="size-4" aria-hidden />
                <span className="max-[575px]:sr-only">
                  {t('issues.filters')}
                </span>
              </button>
              {onCreate && (
                <button
                  type="button"
                  className="glass-primary issue-primary gap-1.5"
                  onClick={onCreate}
                >
                  <Plus className="size-4 shrink-0" aria-hidden />
                  {t('issues.create')}
                </button>
              )}
            </div>
          </div>
          <div
            id={fieldsId}
            className={
              expanded
                ? 'issue-board-filter-fields grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6'
                : 'hidden'
            }
          >
            {(
              [
                ['labels', 'issues.labels'],
                ['assignee_username', 'review.assignee'],
                ['author_username', 'issues.author'],
                ['milestone', 'issues.milestone'],
              ] as const
            ).map(([field, label]) => (
              <label key={field} className="issue-field">
                {t(label)}
                <input
                  className="glass-input issue-input"
                  value={draft[field] ?? ''}
                  onChange={(event) =>
                    setDraft({ ...draft, [field]: event.target.value })
                  }
                />
              </label>
            ))}
            <label className="issue-field">
              {t('issues.orderBy')}
              <select
                className="glass-input issue-input"
                value={draft.order_by}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    order_by: event.target.value as IssueFilters['order_by'],
                  })
                }
              >
                {orderFields.map((value) => (
                  <option key={value} value={value}>
                    {t(`issues.order.${value}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="issue-field">
              {t('issues.direction')}
              <select
                className="glass-input issue-input"
                value={draft.sort}
                onChange={(event) =>
                  setDraft({
                    ...draft,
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
