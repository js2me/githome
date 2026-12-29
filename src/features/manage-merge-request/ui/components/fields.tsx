import { useViewModel } from 'mobx-view-model-solid';
import { createResource, createUniqueId, For, Show } from 'solid-js';
import { getProjectBranches } from '@/shared/api/gitlab/endpoints/repository/get-project-branches';
import { t } from '@/shared/lib/i18n';
import { localDateTime } from '../../model/fields';
import { ManageMergeRequestVM } from '../../model/vm';
import { Metadata } from './metadata';

export function Fields() {
  const model = useViewModel(ManageMergeRequestVM);
  const { request, connection, project, unmountSignal } = model;
  const sourceId = createUniqueId();
  const targetId = createUniqueId();
  const [source] = createResource(() =>
    getProjectBranches(connection, project.id, unmountSignal),
  );
  const [forkTarget] = createResource(
    () => (model.targetId === project.id ? false : model.targetId),
    (id) => getProjectBranches(connection, id, unmountSignal),
  );
  const fork = project.forked_from_project;
  const targetBranches = () =>
    model.targetId === project.id ? source : forkTarget;
  return (
    <>
      <Show when={!request && fork}>
        <label>
          {t('mrManage.targetProject')}
          <select
            name="targetProject"
            onChange={(event) =>
              model.switchTarget(Number(event.currentTarget.value))
            }
          >
            <option value={project.id}>{project.path_with_namespace}</option>
            <option value={fork?.id}>
              {t('mrManage.upstream')} #{fork?.id}
            </option>
          </select>
        </label>
      </Show>
      <div class="grid gap-3 sm:grid-cols-2">
        <label>
          {t('review.mergeSourceBranch')}
          <input
            name="source"
            required
            readOnly={!!request}
            value={request?.source_branch ?? ''}
            list={sourceId}
          />
          <datalist id={sourceId}>
            <For each={source.error ? [] : source()}>
              {(item) => <option value={item.name} />}
            </For>
          </datalist>
        </label>
        <label>
          {t('review.mergeTargetBranch')}
          <input
            name="target"
            required
            readOnly={request?.state === 'merged'}
            value={request?.target_branch ?? project.default_branch ?? ''}
            list={targetId}
          />
          <datalist id={targetId}>
            <For each={targetBranches().error ? [] : targetBranches()()}>
              {(item) => <option value={item.name} />}
            </For>
          </datalist>
        </label>
      </div>
      <label>
        {t('issues.issueTitle')}
        <input
          name="title"
          required
          maxlength={255}
          value={request?.title ?? ''}
        />
      </label>
      <label>
        {t('review.description')}
        <textarea
          rows={5}
          name="description"
          value={request?.description ?? ''}
        />
      </label>
      <Show when={model.targetId} keyed>
        {(_targetId) => <Metadata />}
      </Show>
      <Show when={!request || request.state === 'opened'}>
        <label>
          {t('mrManage.after')}
          <input
            name="after"
            type="datetime-local"
            value={localDateTime(request?.merge_after)}
          />
        </label>
        <div class="flex flex-wrap gap-3">
          {!request && (
            <label>
              <input type="checkbox" name="draft" />
              {t('review.draft')}
            </label>
          )}
          <label>
            <input type="checkbox" name="squash" checked={request?.squash} />
            {t('review.squashCommits')}
          </label>
          <label>
            <input
              type="checkbox"
              name="remove"
              checked={request?.force_remove_source_branch}
            />
            {t('review.deleteSourceBranch')}
          </label>
          {(model.targetId !== project.id ||
            (request?.source_project_id &&
              request.source_project_id !== project.id)) && (
            <label>
              <input
                type="checkbox"
                name="collaboration"
                checked={request?.allow_collaboration}
              />
              {t('mrManage.collaboration')}
            </label>
          )}
        </div>
      </Show>
    </>
  );
}
