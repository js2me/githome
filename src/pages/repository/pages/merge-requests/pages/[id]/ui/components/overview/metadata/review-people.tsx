import { Pencil } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { MergeRequestApprovalView } from '@/shared/lib/gitlab/merge-request-approval-view';
import { t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar';
import { Reviewer } from '@/widgets/request-review/review/reviewer';
import type { MrMetadataEditor } from '../../../../model/metadata/editor';
import { MetadataPicker } from './metadata-picker';

export const ReviewPeople = observer(
  ({
    metadata,
    approvals,
  }: {
    metadata: MrMetadataEditor;
    approvals: MergeRequestApprovalView | null;
  }) => {
    const approvers = approvals?.approved_by ?? [];
    const approvedIds = new Set(approvers.map(({ user }) => user.id));
    const reviewers = new Map(
      (approvals?.reviewers ?? []).map(
        ({ user, state }) => [user.id, { user, state }] as const,
      ),
    );
    for (const user of metadata.reviewers) {
      if (!reviewers.has(user.id))
        reviewers.set(user.id, { user, state: 'unreviewed' });
    }
    const otherApprovers = approvers.filter(
      ({ user }) => !reviewers.has(user.id),
    );

    return (
      <>
        <div className="mr-review-people">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-fg-muted text-sm">
                {t('review.reviewers')}
              </h3>
              {metadata.canUpdate && (
                <button
                  type="button"
                  className="glass-control inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs"
                  aria-haspopup="dialog"
                  aria-label={t('mrMetadata.editReviewers')}
                  disabled={metadata.busy}
                  onClick={() => metadata.open('reviewers')}
                >
                  <Pencil className="size-3.5" aria-hidden />
                  {t('mrMetadata.edit')}
                </button>
              )}
            </div>
            {reviewers.size ? (
              <ul className="flex flex-wrap gap-x-4 gap-y-2">
                {Array.from(reviewers.values(), (reviewer) => (
                  <Reviewer
                    key={reviewer.user.id}
                    reviewer={reviewer}
                    approved={approvedIds.has(reviewer.user.id)}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted text-xs">
                {t('mrMetadata.noReviewers')}
              </p>
            )}
          </div>
          {otherApprovers.length > 0 && (
            <div className="min-w-0">
              <h3 className="mb-2 font-semibold text-fg-muted text-xs">
                {t('review.approvedBy')}
              </h3>
              <ul className="flex flex-wrap gap-x-4 gap-y-2">
                {otherApprovers.map(({ user }) => (
                  <li
                    key={user.id}
                    className="flex min-w-0 max-w-full items-center gap-2 font-medium text-[13px]"
                  >
                    <GitlabAvatar
                      className="size-6 shrink-0 rounded-full object-cover"
                      name={user.name}
                      avatarUrl={user.avatar_url}
                    />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {user.name}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {metadata.field === 'reviewers' && <MetadataPicker model={metadata} />}
      </>
    );
  },
);
