import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { UserMultiselect } from '@/shared/ui/user-multiselect/ui';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';
import { ApprovalRuleFilter } from './approval-rule-filter';
import { MetadataPopup } from './metadata-popup';
export const ReviewerPicker = ({ model }: { model: MrMetadataEditor }) => {
  const open = derived(() => model.field === 'reviewers');
  const candidates = derived(() => model.reviewerCandidates);
  const fromProject = derived(() => open.value && !model.selectedRule);
  const pending = derived(
    () => fromProject.value && model.reviewerSearchPending,
  );
  const loading = derived(
    () => fromProject.value && (pending.value || candidates.value.isLoading),
  );
  const failed = derived(
    () => fromProject.value && !pending.value && candidates.value.error,
  );
  const assigned = derived(() =>
    open.value ? model.assignedReviewersToShow : [],
  );
  const available = derived(() =>
    open.value ? model.availableReviewersToShow : [],
  );
  const assignedLabel = derived(() => t('mrMetadata.assignedReviewers'));
  const availableLabel = derived(() => t('mrMetadata.availableReviewers'));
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
        assigned={assigned.value}
        available={available.value}
        assignedLabel={assignedLabel.value}
        availableLabel={availableLabel.value}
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
            {failed.value ? (
              <p
                role="alert"
                class="px-2 py-1 text-[var(--color-danger-fg)] text-sm"
              >
                {failed.value instanceof Error
                  ? failed.value.message
                  : t('mrMetadata.loadError')}
                <button
                  type="button"
                  class="ml-2 text-fg-link underline"
                  onClick={() => void candidates.value.refetch()}
                >
                  {t('common.retry')}
                </button>
              </p>
            ) : loading.value ? (
              <p role="status" class="px-2 py-1 text-fg-muted text-sm">
                {t('common.loading')}
              </p>
            ) : (
              !available.value.length && (
                <p class="px-2 py-1 text-fg-muted text-sm">
                  {t('mrMetadata.noMatches')}
                </p>
              )
            )}
            {fromProject.value &&
              !loading.value &&
              candidates.value.hasNextPage && (
                <button
                  type="button"
                  class="glass-control mt-1 w-full rounded-lg px-3 py-1.5 text-sm"
                  disabled={candidates.value.isFetchingNextPage}
                  onClick={() => void candidates.value.fetchNextPage()}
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
