import { t } from '@/shared/lib/i18n';
import { UserMultiselect } from '@/shared/ui/user-multiselect/ui';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';
import { ApprovalRuleFilter } from './approval-rule-filter';
import { MetadataPopup } from './metadata-popup';
export const ReviewerPicker = ({ model }: { model: MrMetadataEditor }) => {
  const open = () => model.field === 'reviewers';

  const fromProject = () => open() && !model.selectedRule;
  const pending = () => fromProject() && model.reviewerSearchPending;
  const loading = () =>
    fromProject() && (pending() || model.reviewerCandidates.isLoading);
  const failed = () =>
    fromProject() && !pending() && model.reviewerCandidates.error;
  const assigned = () => (open() ? model.assignedReviewersToShow : []);
  const available = () => (open() ? model.availableReviewersToShow : []);
  const assignedLabel = () => t('mrMetadata.assignedReviewers');
  const availableLabel = () => t('mrMetadata.availableReviewers');
  return (
    <MetadataPopup
      field="reviewers"
      model={model}
      label={t('mrMetadata.addReviewers')}
    >
      <UserMultiselect
        controls={{
          busy: model.busy,
          canUpdate: model.canUpdate,
          selfId: model.profile.data?.id,
          toggle: model.toggleReviewer,
          rereview: model.rereview,
        }}
        assigned={assigned()}
        available={available()}
        assignedLabel={assignedLabel()}
        availableLabel={availableLabel()}
        search={model.search}
        onSearch={(value) => model.setSearch(value)}
        autofocusInput={model.focusPickerInput}
        header={
          <div class="flex items-center justify-between gap-2">
            <h4 class="font-semibold text-sm">{t('review.reviewers')}</h4>
            <span class="rounded-md bg-[var(--glass-hover)] px-2 py-0.5 text-fg-muted text-xs tabular-nums">
              {t('mrMetadata.reviewerCount', {
                total: model.reviewers.length,
              })}
            </span>
          </div>
        }
        footer={
          <>
            {failed() ? (
              <p
                role="alert"
                class="px-2 py-1 text-[var(--color-danger-fg)] text-sm"
              >
                {model.reviewerCandidates.error instanceof Error
                  ? model.reviewerCandidates.error.message
                  : t('mrMetadata.loadError')}
                <button
                  type="button"
                  class="ml-2 text-fg-link underline"
                  onClick={() => void model.reviewerCandidates.refetch()}
                >
                  {t('common.retry')}
                </button>
              </p>
            ) : loading() ? (
              <p role="status" class="px-2 py-1 text-fg-muted text-sm">
                {t('common.loading')}
              </p>
            ) : (
              !available().length && (
                <p class="px-2 py-1 text-fg-muted text-sm">
                  {t('mrMetadata.noMatches')}
                </p>
              )
            )}
            {fromProject() &&
              !loading() &&
              model.reviewerCandidates.hasNextPage && (
                <button
                  type="button"
                  class="glass-control mt-1 w-full rounded-lg px-3 py-1.5 text-sm"
                  disabled={model.reviewerCandidates.isFetchingNextPage}
                  onClick={() => void model.reviewerCandidates.fetchNextPage()}
                >
                  {t('mrMetadata.loadMore')}
                </button>
              )}
          </>
        }
      >
        <ApprovalRuleFilter model={model} />
        {model.errorMessage && (
          <p
            role="alert"
            class="max-h-14 overflow-y-auto whitespace-pre-line text-[var(--color-danger-fg)] text-xs"
          >
            {model.errorMessage}
          </p>
        )}
        {model.rereviewNotice && (
          <p role="status" class="text-fg-muted text-xs">
            {model.rereviewNotice}
          </p>
        )}
      </UserMultiselect>
    </MetadataPopup>
  );
};
