import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { IssueMetadataFieldsVM } from '../../../model/form/issue-metadata-fields';
export const IssueMetadataFields = withPropsViewModel(
  IssueMetadataFieldsVM,
  (_props) => {
    const model = _props.model;
    const userOptions = derived(
      () =>
        new Map(
          [...(_props.issue?.assignees ?? []), ...(model.users.data ?? [])].map(
            (user) => [user.id, user],
          ),
        ),
    );
    const labelOptions = derived(
      () =>
        new Set([
          ...(_props.issue?.labels ?? []),
          ...(model.labels.data ?? [])
            .filter((label) => !label.archived)
            .map(({ name }) => name),
        ]),
    );
    const milestoneOptions = derived(
      () =>
        new Map(
          [
            ...(_props.issue?.milestone ? [_props.issue.milestone] : []),
            ...(model.milestones.data ?? []),
          ].map((item) => [item.id, item]),
        ),
    );
    const resources = derived(() => [
      model.users,
      model.labels,
      model.milestones,
    ]);
    return (
      <div class="space-y-2">
        <div class="grid gap-3 sm:grid-cols-3">
          <label class="issue-field">
            {t('review.assignees')}
            <select
              class="glass-input issue-input"
              multiple
              size={4}
              disabled={!model.users.data}
              value={model.selectedUsers.map(String)}
              onChange={(event) => {
                const ids = Array.from(
                  event.target.selectedOptions,
                  ({ value }) => Number(value),
                );
                model.setSelectedUsers(ids);
                _props.onChange(
                  ids.length === 1 && !_props.issue
                    ? {
                        assignee_id: ids[0],
                        assignee_ids: undefined,
                      }
                    : {
                        assignee_id: undefined,
                        assignee_ids: ids,
                      },
                );
              }}
            >
              {[...userOptions.value.values()].map((user) => (
                <option value={user.id}>
                  {user.name} (@{user.username})
                </option>
              ))}
            </select>
          </label>
          <label class="issue-field">
            {t('issues.labels')}
            <select
              class="glass-input issue-input"
              multiple
              size={4}
              disabled={!model.labels.data}
              value={model.selectedLabels}
              onChange={(event) => {
                const values = Array.from(
                  event.target.selectedOptions,
                  ({ value }) => value,
                );
                model.setSelectedLabels(values);
                _props.onChange({
                  labels: values.join(','),
                });
              }}
            >
              {[...labelOptions.value].map((name) => (
                <option value={name}>{name}</option>
              ))}
            </select>
          </label>
          <label class="issue-field">
            {t('issues.milestone')}
            <select
              class="glass-input issue-input"
              disabled={!model.milestones.data}
              value={model.milestone}
              onChange={(event) => {
                const id = Number(event.target.value);
                model.setMilestone(id);
                _props.onChange({
                  milestone_id: _props.issue || id ? id : undefined,
                });
              }}
            >
              <option value={0}>{t('issues.none')}</option>
              {[...milestoneOptions.value.values()].map((item) => (
                <option value={item.id}>{item.title}</option>
              ))}
            </select>
          </label>
        </div>
        {resources.value.some(({ loading }) => loading) && (
          <p role="status" class="text-fg-muted text-xs">
            {t('common.loading')}
          </p>
        )}
        {resources.value.some(({ error }) => error != null) && (
          <div role="alert" class="flex items-center gap-2 text-sm">
            {t('issues.metadataError')}
            <button
              type="button"
              class="glass-control issue-button"
              onClick={() =>
                resources.value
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
