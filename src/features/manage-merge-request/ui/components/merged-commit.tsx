import { useViewModel } from 'mobx-view-model-solid';
import { createResource, createUniqueId, For } from 'solid-js';
import { mergedCommit } from '@/shared/api/gitlab/endpoints/merge-requests/management/merged-commit';
import { getProjectBranches } from '@/shared/api/gitlab/endpoints/repository/get-project-branches';
import { t } from '@/shared/lib/i18n';
import { ManageMergeRequestVM } from '../../model/vm';

export function MergedCommit() {
  const model = useViewModel(ManageMergeRequestVM);
  const { connection, project, request, unmountSignal } = model;
  const [branches] = createResource(() =>
    getProjectBranches(connection, project.id, unmountSignal),
  );
  const id = createUniqueId();
  return (
    <>
      <p>
        {t('mrManage.commitHint', {
          sha: request && mergedCommit(request)?.slice(0, 12),
        })}
      </p>
      <label>
        {t('review.mergeTargetBranch')}
        <input
          required
          name="branch"
          list={id}
          value={model.action === 'revert' ? request?.target_branch : ''}
        />
        <datalist id={id}>
          <For each={branches.error ? [] : branches()}>
            {(item) => <option value={item.name} />}
          </For>
        </datalist>
      </label>
      {model.action === 'cherry_pick' && (
        <label>
          {t('files.message')}
          <input name="message" />
        </label>
      )}
    </>
  );
}
