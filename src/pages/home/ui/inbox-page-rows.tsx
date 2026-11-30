import { withPropsViewModel } from 'mobx-view-model-react';
import { MrStateBadge, ReviewStatuses } from '@/entities/gitlab-merge-requests';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { HomeReviewRow } from '@/shared/ui/home-dashboard/review-row';
import { InboxPageRowsVM } from '../model/inbox-page-rows';

export const InboxPageRows = withPropsViewModel(
  InboxPageRowsVM,
  ({ model }) => {
    const { rows, onSelect } = model.payload;
    return rows.map((request) => (
      <HomeReviewRow
        key={request.id}
        title={request.title}
        reference={`!${request.iid}`}
        path={request.projectPath}
        author={
          request.author && {
            name: request.author.name || request.author.username || '',
            avatarUrl: request.author.avatar_url,
          }
        }
        sourceBranch={request.source_branch}
        targetBranch={request.target_branch}
        updatedAt={request.updated_at}
        comments={request.user_notes_count}
        onSelect={() => onSelect(request)}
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
    ));
  },
);
