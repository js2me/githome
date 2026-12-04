import { observer } from 'mobx-react-lite';
import type { ForgePullRequest } from '@/shared/api/forge/contracts';
import { cn } from '@/shared/lib/cn';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { repositoryLinkClass } from '@/widgets/request-review/ui/components/header/action-classes';
import { RequestHeader } from '@/widgets/request-review/ui/components/header/request-header';
import type { ForgeWorkspaceVM } from '../../../../model/vm';
import { GithubManagePullRequest } from '../pull-request/manage';
import { GithubReactions } from '../pull-request/reactions';

export const GithubReviewHeader = observer(
  ({
    model,
    request,
  }: {
    model: ForgeWorkspaceVM;
    request: ForgePullRequest;
  }) => (
    <RequestHeader
      provider="GitHub"
      mergeRequest={{
        iid: request.number,
        title: request.title,
        state: request.state === 'open' ? 'opened' : request.state,
        web_url: parseWebUrl(request.webUrl)?.href,
        draft: request.draft,
        source_branch: request.sourceBranch,
        target_branch: request.targetBranch,
        created_at: request.createdAt,
        assignees: request.assignees,
        has_conflicts: request.mergeable === false,
        merge_status: request.mergeable === true ? 'can_be_merged' : undefined,
        author: request.author && {
          ...request.author,
          avatar_url: request.author.avatarUrl,
        },
      }}
      projectPath={
        model.repository && (
          <button
            className={cn(repositoryLinkClass, 'cursor-pointer')}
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
  ),
);
