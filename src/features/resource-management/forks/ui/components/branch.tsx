import { useViewModel } from 'mobx-view-model-solid';
import { createResource } from 'solid-js';
import { BranchField } from '@/features/manage-merge-request/ui/components/picker/branch-field';
import { getProjectBranches } from '@/shared/api/gitlab/endpoints/repository/get-project-branches';
import { t } from '@/shared/lib/i18n';
import { ForksVM } from '../../model/vm';
import '@/features/manage-merge-request/ui/dialog.css';

export function ForkBranch() {
  const model = useViewModel(ForksVM);
  const [branches] = createResource(() =>
    getProjectBranches(
      model.scope.connection,
      model.scope.id,
      model.unmountSignal,
    ),
  );
  return (
    <>
      <p class="gh-hint">
        {t('forks.branchHint', { project: model.report?.source?.fullPath })}
      </p>
      <BranchField
        name="target"
        branches={branches}
        value={model.input}
        onChange={model.setInput}
      />
    </>
  );
}
