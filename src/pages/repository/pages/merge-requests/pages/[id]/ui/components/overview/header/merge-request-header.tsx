import { observer } from 'mobx-react-lite';
import { LocalChangesToggle } from '@/features/local-changes/ui';
import { RequestHeader } from '@/widgets/request-review/ui/components/header/request-header';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrLifecycleActions } from '../lifecycle/mr-lifecycle-actions';
import { MergeRequestDiffStats } from './merge-request-diff-stats';
import { MergeRequestReactions } from './merge-request-reactions';
import { MrActionsMenu } from './mr-actions-menu';

export const MergeRequestHeader = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const page = model.parentViewModel;
    const info = page.mrInfo;
    const detail = info.detailView;
    if (!detail) return null;
    const { mergeRequest } = detail;
    const { project } = page;
    const connection = model.globals.stores.settings.activeConnection;
    return (
      <RequestHeader
        provider="GitLab"
        mergeRequest={mergeRequest}
        isMerging={model.merge.isMerging}
        jira={page.jiraSummary}
        reactions={<MergeRequestReactions model={info.reactions} />}
        diffStats={
          !model.localChanges.active && (
            <MergeRequestDiffStats diff={info.gitDiff} />
          )
        }
        branchActions={<LocalChangesToggle model={model.localChanges} />}
        actions={
          <MrLifecycleActions
            key={`lifecycle-${mergeRequest.web_url}`}
            model={model}
          />
        }
        trailingActions={
          <MrActionsMenu
            key={`${connection?.id}:${model.parentViewModel.projectId}:${mergeRequest.iid}`}
            context={project && connection ? { project, connection } : null}
            detail={model}
            request={mergeRequest}
          />
        }
      />
    );
  },
);
