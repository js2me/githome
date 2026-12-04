import { observer } from 'mobx-react-lite';
import { RequestHeader } from '@/widgets/request-review/ui/components/header/request-header';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrProjectPath } from '../../navigation/mr-project-path';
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
    return (
      <RequestHeader
        provider="GitLab"
        mergeRequest={mergeRequest}
        isMerging={model.merge.isMerging}
        jira={page.jiraSummary}
        projectPath={<MrProjectPath model={model} />}
        reactions={<MergeRequestReactions model={info.reactions} />}
        diffStats={<MergeRequestDiffStats diff={info.gitDiff} />}
        actions={
          <MrLifecycleActions
            key={`lifecycle-${mergeRequest.web_url}`}
            model={model}
          />
        }
      />
    );
  },
);
