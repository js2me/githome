import { withPropsViewModel } from 'mobx-view-model-react';
import { updateIssueTime } from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { IssueTimeTrackingVM } from '../../../../model/detail/sidebar/issue-time-tracking';
import { IssueError } from '../../issue-error';

export const IssueTimeTracking = withPropsViewModel(
  IssueTimeTrackingVM,
  ({ model, scope, target, stats, canEdit, reload }) => {
    const { action, duration, type, setDuration, setType } = model;
    return (
      <details className="glass-panel issue-card space-y-2 text-sm">
        <summary className="cursor-pointer font-semibold">
          {t('issues.time')}
        </summary>
        <p className="text-fg-muted">
          {t('issues.estimate')}
          {' · '}
          {stats.human_time_estimate ?? t('issues.none')}
        </p>
        <p className="text-fg-muted">
          {t('issues.spent')}
          {' · '}
          {stats.human_total_time_spent ?? t('issues.none')}
        </p>
        {canEdit && (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!duration.trim()) return;
              void action.run(
                () =>
                  updateIssueTime(
                    scope.connection,
                    target,
                    type,
                    duration.trim(),
                  ),
                () => {
                  setDuration('');
                  reload();
                },
              );
            }}
          >
            <label className="issue-field">
              {t('issues.timeAction')}
              <select
                className="glass-input issue-input"
                value={type}
                onChange={(event) => setType(event.target.value as typeof type)}
              >
                <option value="time_estimate">{t('issues.estimate')}</option>
                <option value="add_spent_time">{t('issues.addSpent')}</option>
              </select>
            </label>
            <label className="issue-field">
              {t('issues.duration')}
              <input
                className="glass-input issue-input"
                placeholder="1h 30m"
                value={duration}
                required
                onChange={(event) => setDuration(event.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="glass-control issue-button"
                disabled={action.pending || !duration.trim()}
              >
                {t('common.save')}
              </button>
              <button
                type="button"
                className="glass-control issue-button"
                disabled={action.pending}
                onClick={() => {
                  const mode =
                    type === 'time_estimate'
                      ? 'reset_time_estimate'
                      : 'reset_spent_time';
                  if (window.confirm(t('issues.confirmTimeReset')))
                    void action.run(
                      () => updateIssueTime(scope.connection, target, mode),
                      reload,
                    );
                }}
              >
                {t('issues.resetTime')}
              </button>
            </div>
          </form>
        )}
        <IssueError error={action.error} />
      </details>
    );
  },
);
