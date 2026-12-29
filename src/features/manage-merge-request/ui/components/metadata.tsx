import { useViewModel } from 'mobx-view-model-solid';
import { createResource, For, onCleanup, Show } from 'solid-js';
import {
  getIssueAssignees,
  getIssueLabels,
  getIssueMilestones,
} from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { ManageMergeRequestVM } from '../../model/vm';

export function Metadata() {
  const model = useViewModel(ManageMergeRequestVM);
  const { request, connection, targetId } = model;
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  const [users, { refetch: reloadUsers }] = createResource(() =>
    getIssueAssignees(connection, targetId, controller.signal),
  );
  const [labels, { refetch: reloadLabels }] = createResource(() =>
    getIssueLabels(connection, targetId, controller.signal),
  );
  const [milestones, { refetch: reloadMilestones }] = createResource(() =>
    getIssueMilestones(connection, targetId, controller.signal),
  );
  const resources = [users, labels, milestones];
  const selected = (el: HTMLSelectElement) =>
    Array.from(el.selectedOptions, ({ value }) => value);
  return (
    <div class="grid min-w-0 gap-3 sm:grid-cols-2">
      <For each={['assignees', 'reviewers'] as const}>
        {(kind) => {
          const assigned = request?.[kind] ?? [];
          const available = () =>
            new Map(
              [...assigned, ...(users.error ? [] : (users() ?? []))].map(
                (user) => [user.id, user],
              ),
            );
          return (
            <label>
              {t(
                kind === 'assignees' ? 'review.assignees' : 'review.reviewers',
              )}
              <select
                multiple
                size={4}
                disabled={users.loading || !!users.error}
                onChange={(event) => {
                  const ids = selected(event.currentTarget).map(Number);
                  model.patch(
                    kind === 'assignees'
                      ? { assignee_ids: ids }
                      : { reviewer_ids: ids },
                  );
                }}
              >
                <For each={[...available().values()].filter((user) => user.id)}>
                  {(user) => (
                    <option
                      value={user.id}
                      selected={assigned.some((item) => item.id === user.id)}
                    >
                      {user.name} (@{user.username})
                    </option>
                  )}
                </For>
              </select>
            </label>
          );
        }}
      </For>
      <label>
        {t('mrMetadata.labels')}
        <select
          multiple
          size={4}
          disabled={labels.loading || !!labels.error}
          onChange={(event) =>
            model.patch({ labels: selected(event.currentTarget).join(',') })
          }
        >
          <For
            each={[
              ...new Set([
                ...(request?.labels ?? []),
                ...(labels.error ? [] : (labels() ?? []))
                  .filter((label) => !label.archived)
                  .map((label) => label.name),
              ]),
            ]}
          >
            {(name) => (
              <option selected={request?.labels?.includes(name)}>{name}</option>
            )}
          </For>
        </select>
      </label>
      <label>
        {t('issues.milestone')}
        <select
          disabled={milestones.loading || !!milestones.error}
          onChange={(event) =>
            model.patch({ milestone_id: Number(event.currentTarget.value) })
          }
        >
          <option value={0}>{t('issues.none')}</option>
          <For
            each={[
              ...new Map(
                [
                  ...(request?.milestone ? [request.milestone] : []),
                  ...(milestones.error ? [] : (milestones() ?? [])),
                ].map((item) => [item.id, item]),
              ).values(),
            ]}
          >
            {(item) => (
              <option
                value={item.id}
                selected={request?.milestone?.id === item.id}
              >
                {item.title}
              </option>
            )}
          </For>
        </select>
      </label>
      <Show when={resources.some((resource) => resource.error)}>
        <p role="alert">
          {t('issues.metadataError')}{' '}
          <button
            class="glass-control rounded px-2"
            type="button"
            onClick={() => {
              if (users.error) void reloadUsers();
              if (labels.error) void reloadLabels();
              if (milestones.error) void reloadMilestones();
            }}
          >
            {t('common.retry')}
          </button>
        </p>
      </Show>
    </div>
  );
}
