import { useViewModel } from 'mobx-view-model-solid';
import type { ForgePullRequest } from '@/shared/api/forge/contracts';
import { cn } from '@/shared/lib/cn';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { repositoryLinkClass } from '@/widgets/request-review/ui/components/header/action-classes';
import { RequestHeader } from '@/widgets/request-review/ui/components/header/request-header';
import { ForgeWorkspaceVM } from '../../../../model/vm';
import { GithubManagePullRequest } from '../pull-request/manage';
import { GithubReactions } from '../pull-request/reactions';
export const GithubReviewHeader = (props: { request: ForgePullRequest }) => {
  const model = useViewModel(ForgeWorkspaceVM);

  return (
    <RequestHeader
      provider="GitHub"
      mergeRequest={{
        iid: props.request.number,
        title: props.request.title,
        state: props.request.state === 'open' ? 'opened' : props.request.state,
        web_url: parseWebUrl(props.request.webUrl)?.href,
        draft: props.request.draft,
        source_branch: props.request.sourceBranch,
        target_branch: props.request.targetBranch,
        created_at: props.request.createdAt,
        assignees: props.request.assignees,
        has_conflicts: props.request.mergeable === false,
        merge_status:
          props.request.mergeable === true ? 'can_be_merged' : undefined,
        author: props.request.author && {
          ...props.request.author,
          avatar_url: props.request.author.avatarUrl,
        },
      }}
      projectPath={
        model.repository && (
          <button
            class={cn(repositoryLinkClass, 'cursor-pointer')}
            title={model.repository}
            type="button"
            onClick={() =>
              model.repository &&
              model.openGithubResource(model.repository, null)
            }
          >
            {model.repository}
          </button>
        )
      }
      actions={
        <GithubManagePullRequest model={model.githubReview.pullActions} />
      }
      reactions={<GithubReactions model={model.githubReview.metadata} />}
    />
  );
};
