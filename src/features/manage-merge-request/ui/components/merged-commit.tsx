import { useViewModel } from 'mobx-view-model-solid';
import { createResource, createSignal } from 'solid-js';
import { mergedCommit } from '@/shared/api/gitlab/endpoints/merge-requests/management/merged-commit';
import { getProjectBranches } from '@/shared/api/gitlab/endpoints/repository/get-project-branches';
import { t } from '@/shared/lib/i18n';
import { ManageMergeRequestVM } from '../../model/vm';
import { BranchField } from './picker/branch-field';

export function MergedCommit() {
  const model = useViewModel(ManageMergeRequestVM);
  const { connection, project, request, unmountSignal } = model;
  const [branches] = createResource(() =>
    getProjectBranches(connection, project.id, unmountSignal),
  );
  const [branch, setBranch] = createSignal(
    model.action === 'revert' ? (request?.target_branch ?? '') : '',
  );
  return (
    <>
      <p>
        {t('mrManage.commitHint', {
          sha: request && mergedCommit(request)?.slice(0, 12),
        })}
      </p>
      <BranchField
        name="branch"
        value={branch()}
        onChange={setBranch}
        branches={branches}
      />
      {model.action === 'cherry_pick' && (
        <label class="gh-field">
          {t('files.message')}
          <input class="gh-input" name="message" />
        </label>
      )}
    </>
  );
}
