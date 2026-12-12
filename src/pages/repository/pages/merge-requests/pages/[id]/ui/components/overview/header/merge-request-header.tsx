import { observer } from 'mobx-react-lite';
import { LocalChangesToggle } from '@/features/local-changes/ui';
import { CloneMergeRequest } from '@/features/local-cloning/ui';
import { localCloningApi } from '@/shared/lib/local-copies/platform';
import { RequestHeader } from '@/widgets/request-review/ui/components/header/request-header';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrLifecycleActions } from '../lifecycle/mr-lifecycle-actions';
import { MergeRequestDiffStats } from './merge-request-diff-stats';
import { MergeRequestReactions } from './merge-request-reactions';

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
          <>
            {localCloningApi() &&
              project &&
              connection &&
              mergeRequest.source_project_id !== null && (
                <CloneMergeRequest
                  key={`${connection.id}:${project.id}:${mergeRequest.iid}`}
                  project={project}
                  connection={connection}
                  request={mergeRequest}
                />
              )}
            <MrLifecycleActions
              key={`lifecycle-${mergeRequest.web_url}`}
              model={model}
            />
          </>
        }
      />
    );
  },
);
