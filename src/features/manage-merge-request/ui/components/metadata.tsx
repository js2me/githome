import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createResource, For, onCleanup, Show } from 'solid-js';
import {
  getIssueAssignees,
  getIssueLabels,
  getIssueMilestones,
} from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { Flag, Person, Persons, Tag } from '@/shared/lib/solid/icons';
import { memberChoices } from '../../model/picker';
import { ManageMergeRequestVM } from '../../model/vm';
import { MetadataField } from './picker/metadata-field';

export function Metadata() {
  const model = useViewModel(ManageMergeRequestVM);
  const { request, connection, targetId, target } = model;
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
  const labelChoices = createMemo(() => {
    const options = new Map<
      string,
      { id: string; name: string; color?: string }
    >();
    for (const name of request?.labels ?? [])
      options.set(name, { id: name, name });
    for (const label of labels.loading || labels.error
      ? []
      : (labels() ?? [])) {
      if (!label.archived)
        options.set(label.name, {
          id: label.name,
          name: label.name,
          color: label.color,
        });
    }
    return [...options.values()];
  });
  const milestoneChoices = createMemo(() => {
    const existing = request?.milestone ? [request.milestone] : [];
    const options = new Map(
      [
        ...existing,
        ...(milestones.loading || milestones.error ? [] : (milestones() ?? [])),
      ].map((item) => [item.id, item.title]),
    );
    return [...options].map(([id, name]) => ({ id: String(id), name }));
  });
  return (
    <div class="mr-meta">
      <For each={['reviewers', 'assignees'] as const}>
        {(kind) => {
          const assigned = request?.[kind] ?? [];
          const reviewers = kind === 'reviewers';
          const choices = createMemo(() =>
            memberChoices([
              ...assigned,
              ...(users.loading || users.error ? [] : (users() ?? [])),
            ]),
          );
          return (
            <MetadataField
              label={t(reviewers ? 'review.reviewers' : 'review.assignees')}
              icon={reviewers ? <Persons /> : <Person />}
              placeholder={t('mrMetadata.searchUsers')}
              choices={choices()}
              selected={target.selected[kind]}
              onChange={(items) => target.select(kind, items)}
              multiple
              loading={users.loading}
              failed={!!users.error}
            />
          );
        }}
      </For>
      <MetadataField
        label={t('mrMetadata.labels')}
        icon={<Tag />}
        placeholder={t('mrMetadata.searchLabels')}
        choices={labelChoices()}
        selected={target.selected.labels}
        onChange={(items) => target.select('labels', items)}
        multiple
        loading={labels.loading}
        failed={!!labels.error}
      />
      <MetadataField
        label={t('issues.milestone')}
        icon={<Flag />}
        placeholder={t('mrManage.findMilestone')}
        choices={milestoneChoices()}
        selected={target.selected.milestone}
        onChange={(items) => target.select('milestone', items)}
        loading={milestones.loading}
        failed={!!milestones.error}
      />
      <Show when={resources.some((resource) => resource.error)}>
        <p class="gh-error" role="alert">
          {t('issues.metadataError')}{' '}
          <button
            class="gh-btn gh-btn-sm"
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
