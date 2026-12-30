import { useViewModel, withPropsViewModel } from 'mobx-view-model-solid';
import { MrStateBadge } from '@/entities/gitlab-merge-requests/ui/components/mr-state-badge';
import { RequestRow } from '@/entities/gitlab-merge-requests/ui/components/request-row';
import { ReviewStatuses } from '@/entities/gitlab-merge-requests/ui/components/review-statuses';
import { t } from '@/shared/lib/i18n';
import { Comment } from '@/shared/lib/solid/icons';
import { MrListPageVM } from '../../model/mr-list-page';
import { MergeRequestsPageVM } from '../../model/vm';
import { MrListReactions } from './mr-list-reactions';
export const MergeRequestListRows = withPropsViewModel(
  MrListPageVM,
  ({ model }) => {
    const selection = useViewModel(MergeRequestsPageVM).bulk;
    return (
      <>
        {model.payload.mergeRequests.map((mr) => (
          <RequestRow
            href={
              model.payload.projectId
                ? `/repository/${model.payload.projectId}/merge-requests/${mr.iid}`
                : undefined
            }
            statusId={`mr-list-status-${mr.id}`}
            label={t(selection.active ? 'mrBulk.select' : 'review.open3', {
              v1: mr.iid,
              v2: mr.title,
            })}
            number={`!${mr.iid}`}
            title={mr.title}
            labels={model.labelsFor(mr)}
            author={mr.author}
            authorName={
              mr.author?.name ??
              mr.author?.username ??
              t('review.unknownAuthor')
            }
            avatarUrl={mr.author?.avatar_url}
            updatedAt={mr.updated_at}
            sourceBranch={mr.source_branch}
            targetBranch={mr.target_branch}
            selected={model.payload.selectedMergeRequestIid === mr.iid}
            checked={selection.active ? selection.checked(mr.id) : undefined}
            onSelect={() =>
              selection.active
                ? selection.toggle(mr)
                : model.payload.onSelect(mr)
            }
            status={
              <>
                <MrStateBadge mergeRequest={mr} />
                <ReviewStatuses
                  approval={
                    (model.approvals.error
                      ? undefined
                      : model.approvals.data)?.[mr.iid]
                  }
                  discussions={
                    (model.discussions.error
                      ? undefined
                      : model.discussions.data)?.[mr.iid]
                  }
                />
                <MrListReactions
                  projectId={model.payload.projectId}
                  mergeRequest={mr}
                />
                {mr.user_notes_count != null && mr.user_notes_count > 0 && (
                  <span
                    class="inline-flex items-center gap-1 text-fg-muted text-xs tabular-nums"
                    title={t('review.comments2', {
                      v1: mr.user_notes_count,
                    })}
                  >
                    <Comment width={14} height={14} aria-hidden="true" />
                    <span class="sr-only">{t('review.comments3')} </span>
                    {mr.user_notes_count}
                  </span>
                )}
              </>
            }
          />
        ))}
      </>
    );
  },
);
