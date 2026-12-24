import { withPropsViewModel } from 'mobx-view-model-solid';
import { updateIssueTime } from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { IssueTimeTrackingVM } from '../../../../model/detail/sidebar/issue-time-tracking';
import { IssueError } from '../../issue-error';
export const IssueTimeTracking = withPropsViewModel(
  IssueTimeTrackingVM,
  (_props) => {
    const model = _props.model;
    const type = model.type;
    return (
      <details class="glass-panel issue-card space-y-2 text-sm">
        <summary class="cursor-pointer font-semibold">
          {t('issues.time')}
        </summary>
        <p class="text-fg-muted">
          {t('issues.estimate')}
          {' · '}
          {_props.stats.human_time_estimate ?? t('issues.none')}
        </p>
        <p class="text-fg-muted">
          {t('issues.spent')}
          {' · '}
          {_props.stats.human_total_time_spent ?? t('issues.none')}
        </p>
        {_props.canEdit && (
          <form
            class="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!model.duration.trim()) return;
              void model.action.run(
                () =>
                  updateIssueTime(
                    _props.scope.connection,
                    _props.target,
                    type,
                    model.duration.trim(),
                  ),
                () => {
                  model.setDuration('');
                  _props.reload();
                },
              );
            }}
          >
            <label class="issue-field">
              {t('issues.timeAction')}
              <select
                class="glass-input issue-input"
                value={type}
                onChange={(event) =>
                  model.setType(event.target.value as typeof type)
                }
              >
                <option value="time_estimate">{t('issues.estimate')}</option>
                <option value="add_spent_time">{t('issues.addSpent')}</option>
              </select>
            </label>
            <label class="issue-field">
              {t('issues.duration')}
              <input
                class="glass-input issue-input"
                placeholder="1h 30m"
                value={model.duration}
                required
                onInput={(event) => model.setDuration(event.target.value)}
              />
            </label>
            <div class="flex flex-wrap gap-2">
              <button
                type="submit"
                class="glass-control issue-button"
                disabled={model.action.pending || !model.duration.trim()}
              >
                {t('common.save')}
              </button>
              <button
                type="button"
                class="glass-control issue-button"
                disabled={model.action.pending}
                onClick={() => {
                  const mode =
                    type === 'time_estimate'
                      ? 'reset_time_estimate'
                      : 'reset_spent_time';
                  if (window.confirm(t('issues.confirmTimeReset')))
                    void model.action.run(
                      () =>
                        updateIssueTime(
                          _props.scope.connection,
                          _props.target,
                          mode,
                        ),
                      _props.reload,
                    );
                }}
              >
                {t('issues.resetTime')}
              </button>
            </div>
          </form>
        )}
        <IssueError error={model.action.error} />
      </details>
    );
  },
);
