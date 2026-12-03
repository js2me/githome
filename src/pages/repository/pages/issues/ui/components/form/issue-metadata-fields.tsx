import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { IssueMetadataFieldsVM } from '../../../model/form/issue-metadata-fields';

export const IssueMetadataFields = withPropsViewModel(
  IssueMetadataFieldsVM,
  ({ model, issue, onChange }) => {
    const {
      users,
      labels,
      milestones,
      selectedUsers,
      selectedLabels,
      milestone,
      setSelectedUsers,
      setSelectedLabels,
      setMilestone,
    } = model;

    const userOptions = new Map(
      [...(issue?.assignees ?? []), ...(users.data ?? [])].map((user) => [
        user.id,
        user,
      ]),
    );
    const labelOptions = new Set([
      ...(issue?.labels ?? []),
      ...(labels.data ?? [])
        .filter((label) => !label.archived)
        .map(({ name }) => name),
    ]);
    const milestoneOptions = new Map(
      [
        ...(issue?.milestone ? [issue.milestone] : []),
        ...(milestones.data ?? []),
      ].map((item) => [item.id, item]),
    );
    const resources = [users, labels, milestones];

    return (
      <div className="space-y-2">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="issue-field">
            {t('review.assignees')}
            <select
              className="glass-input issue-input"
              multiple
              size={4}
              disabled={!users.data}
              value={selectedUsers.map(String)}
              onChange={(event) => {
                const ids = Array.from(
                  event.target.selectedOptions,
                  ({ value }) => Number(value),
                );
                setSelectedUsers(ids);
                onChange(
                  ids.length === 1 && !issue
                    ? { assignee_id: ids[0], assignee_ids: undefined }
                    : { assignee_id: undefined, assignee_ids: ids },
                );
              }}
            >
              {[...userOptions.values()].map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name} (@{user.username})
                </option>
              ))}
            </select>
          </label>
          <label className="issue-field">
            {t('issues.labels')}
            <select
              className="glass-input issue-input"
              multiple
              size={4}
              disabled={!labels.data}
              value={selectedLabels}
              onChange={(event) => {
                const values = Array.from(
                  event.target.selectedOptions,
                  ({ value }) => value,
                );
                setSelectedLabels(values);
                onChange({ labels: values.join(',') });
              }}
            >
              {[...labelOptions].map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="issue-field">
            {t('issues.milestone')}
            <select
              className="glass-input issue-input"
              disabled={!milestones.data}
              value={milestone}
              onChange={(event) => {
                const id = Number(event.target.value);
                setMilestone(id);
                onChange({ milestone_id: issue || id ? id : undefined });
              }}
            >
              <option value={0}>{t('issues.none')}</option>
              {[...milestoneOptions.values()].map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        {resources.some(({ loading }) => loading) && (
          <p role="status" className="text-fg-muted text-xs">
            {t('common.loading')}
          </p>
        )}
        {resources.some(({ error }) => error != null) && (
          <div role="alert" className="flex items-center gap-2 text-sm">
            {t('issues.metadataError')}
            <button
              type="button"
              className="glass-control issue-button"
              onClick={() =>
                resources
                  .filter(({ error }) => error != null)
                  .forEach(({ reload }) => {
                    reload();
                  })
              }
            >
              {t('common.retry')}
            </button>
          </div>
        )}
      </div>
    );
  },
);
