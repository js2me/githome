import { withPropsViewModel } from 'mobx-view-model-solid';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { HomeReviewRow } from '@/shared/ui/home-dashboard/ui/components/review-row';
import { GitLabReviewRowsVM } from '../model/review-rows';
import { MrStateBadge } from './components/mr-state-badge';
import { ReviewStatuses } from './components/review-statuses';
export const GitLabReviewRows = withPropsViewModel(
  GitLabReviewRowsVM,
  ({ model }) => {
    return (
      <>
        {model.payload.rows.map((request) => (
          <HomeReviewRow
            href={`/repository/${request.project_id}/merge-requests/${request.iid}`}
            title={request.title}
            reference={`!${request.iid}`}
            path={request.projectPath}
            author={
              request.author && {
                id: request.author.id,
                username: request.author.username,
                name: request.author.name || request.author.username || '',
                avatarUrl: request.author.avatar_url,
              }
            }
            sourceBranch={request.source_branch}
            targetBranch={request.target_branch}
            updatedAt={request.updated_at}
            comments={request.user_notes_count}
            onSelect={() => model.payload.onSelect(request)}
            statuses={
              <>
                <MrStateBadge mergeRequest={request} />
                <ReviewStatuses {...model.statusesFor(request)} />
                {request.head_pipeline && (
                  <PipelineStatus status={request.head_pipeline.status} />
                )}
              </>
            }
          />
        ))}
      </>
    );
  },
);
