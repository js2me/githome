import type { ForgePullRequest } from '@/shared/api/forge/contracts';
import { cn } from '@/shared/lib/cn';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { repositoryLinkClass } from '@/widgets/request-review/ui/components/header/action-classes';
import { RequestHeader } from '@/widgets/request-review/ui/components/header/request-header';
import type { ForgeWorkspaceVM } from '../../../../model/vm';
import { GithubManagePullRequest } from '../pull-request/manage';
import { GithubReactions } from '../pull-request/reactions';
export const GithubReviewHeader = (_props: {
  model: ForgeWorkspaceVM;
  request: ForgePullRequest;
}) => {
  const model = _props.model;
  return (
    <RequestHeader
      provider="GitHub"
      mergeRequest={{
        iid: _props.request.number,
        title: _props.request.title,
        state:
          _props.request.state === 'open' ? 'opened' : _props.request.state,
        web_url: parseWebUrl(_props.request.webUrl)?.href,
        draft: _props.request.draft,
        source_branch: _props.request.sourceBranch,
        target_branch: _props.request.targetBranch,
        created_at: _props.request.createdAt,
        assignees: _props.request.assignees,
        has_conflicts: _props.request.mergeable === false,
        merge_status:
          _props.request.mergeable === true ? 'can_be_merged' : undefined,
        author: _props.request.author && {
          ..._props.request.author,
          avatar_url: _props.request.author.avatarUrl,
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
