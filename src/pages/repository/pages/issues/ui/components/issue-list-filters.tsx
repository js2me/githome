import { Magnifier, Sliders } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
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
  ({ model, filters, onChange }) => {
    const { draft, setDraft } = model;
    return (
      <div className="issue-board-filters">
        <form
          className="issue-board-filter-form"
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
          <details>
            <summary className="glass-control issue-button issue-board-filter-toggle">
              <Sliders className="size-4" aria-hidden />
              {t('issues.filters')}
            </summary>
            <div className="issue-board-filter-fields grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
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
          </details>
        </form>
      </div>
    );
  },
);
