import { createMemo, For } from 'solid-js';
import type { MergeRequestApprovalView } from '@/shared/lib/gitlab/merge-request-approval-view';
import { t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { Reviewer } from '@/widgets/request-review/ui/components/review/reviewer';
import type { MrMetadataEditor } from '../../../../model/metadata/editor';
import { ReviewerPicker } from './pickers/reviewer-picker';
export const ReviewPeople = (props: {
  metadata: MrMetadataEditor;
  approvals: MergeRequestApprovalView | null;
}) => {
  const approvers = () => props.approvals?.approved_by ?? [];
  const error = createMemo(
    () => props.metadata.field === null && props.metadata.errorFor('reviewers'),
  );
  const approvedIds = createMemo(
    () => new Set(approvers().map(({ user }) => user.id)),
  );
  const reviewers = createMemo(() => {
    const byId = new Map(
      (props.approvals?.reviewers ?? []).map(
        ({ user, state }) => [user.id, { user, state }] as const,
      ),
    );
    for (const user of props.metadata.reviewers) {
      if (!byId.has(user.id)) byId.set(user.id, { user, state: 'unreviewed' });
    }
    return byId;
  });
  const otherApprovers = createMemo(() =>
    approvers().filter(({ user }) => !reviewers().has(user.id)),
  );
  return (
    <div class="mr-review-people">
      <div
        class="mr-review-reviewers min-w-0"
        data-empty={reviewers().size === 0 || undefined}
      >
        <h3 class="mr-review-people-title mb-2 font-semibold text-fg-muted text-sm">
          {t('review.reviewers')}
        </h3>
        <ul class="flex flex-wrap items-center gap-x-4 gap-y-2 [container-type:inline-size]">
          {props.metadata.canUpdate && (
            <li>
              <ReviewerPicker model={props.metadata} />
            </li>
          )}
          {Array.from(reviewers().values(), (reviewer) => (
            <For each={[reviewer.user.id]}>
              {() => (
                <Reviewer
                  reviewer={reviewer}
                  approved={approvedIds().has(reviewer.user.id)}
                  onRemove={
                    props.metadata.canUpdate && reviewer.user.username
                      ? () =>
                          void props.metadata.removeReviewer(
                            reviewer.user.username,
                          )
                      : undefined
                  }
                  removeDisabled={props.metadata.busy}
                />
              )}
            </For>
          ))}
          {!reviewers().size && (
            <li class="text-fg-muted text-xs">{t('mrMetadata.noReviewers')}</li>
          )}
        </ul>
        {error() && (
          <p
            role="alert"
            class="mt-2 whitespace-pre-line text-[var(--color-danger-fg)] text-xs"
          >
            {error()}
          </p>
        )}
      </div>
      {otherApprovers().length > 0 && (
        <div class="min-w-0">
          <h3 class="mr-review-people-title mb-2 font-semibold text-fg-muted text-xs">
            {t('review.approvedBy')}
          </h3>
          <ul class="flex flex-wrap gap-x-4 gap-y-2">
            {otherApprovers().map(({ user }) => (
              <li class="flex min-w-0 max-w-full items-center gap-2 font-medium text-[13px]">
                <GitlabAvatar
                  className="size-6 shrink-0 rounded-full object-cover"
                  name={user.name}
                  avatarUrl={user.avatar_url}
                />
                <GitlabUserPopover
                  className="min-w-0 [overflow-wrap:anywhere]"
                  user={user}
                >
                  {user.name}
                </GitlabUserPopover>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
