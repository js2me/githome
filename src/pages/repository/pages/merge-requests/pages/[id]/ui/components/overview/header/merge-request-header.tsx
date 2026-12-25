import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { LocalChangesToggle } from '@/features/local-changes/ui';
import { RequestHeader } from '@/widgets/request-review/ui/components/header/request-header';
import { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrLifecycleActions } from '../lifecycle/mr-lifecycle-actions';
import { MergeRequestDiffStats } from './merge-request-diff-stats';
import { MergeRequestReactions } from './merge-request-reactions';
import { MrActionsMenu } from './mr-actions-menu';
export const MergeRequestHeader = () => {
  const model = useViewModel(MergeRequestDetailVM);

  const info = model.parentViewModel.mrInfo;
  const context = () => {
    const project = model.parentViewModel.project;
    const connection = model.globals.stores.settings.activeConnection;
    return project && connection ? { project, connection } : null;
  };
  return (
    <Show when={info.detailView}>
      {(current) => (
        <RequestHeader
          provider="GitLab"
          mergeRequest={current().mergeRequest}
          isMerging={model.merge.isMerging}
          jira={model.parentViewModel.jiraSummary}
          reactions={<MergeRequestReactions model={info.reactions} />}
          diffStats={
            !model.localChanges.active && (
              <MergeRequestDiffStats diff={info.gitDiff} />
            )
          }
          branchActions={<LocalChangesToggle model={model.localChanges} />}
          actions={<MrLifecycleActions />}
          trailingActions={
            <MrActionsMenu
              context={context()}
              request={current().mergeRequest}
            />
          }
        />
      )}
    </Show>
  );
};
