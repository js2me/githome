import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { UserMultiselect } from '@/shared/ui/user-multiselect/ui';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';
import { ApprovalRuleFilter } from './approval-rule-filter';
import { MetadataPopup } from './metadata-popup';

export const ReviewerPicker = observer(
  ({ model }: { model: MrMetadataEditor }) => {
    const open = model.field === 'reviewers';
    const candidates = model.reviewerCandidates;
    const fromProject = open && !model.selectedRule;
    const pending = fromProject && model.reviewerSearchPending;
    const loading = fromProject && (pending || candidates.isLoading);
    const failed = fromProject && !pending && candidates.error;
    const assigned = open ? model.assignedReviewersToShow : [];
    const available = open ? model.availableReviewersToShow : [];
    const assignedLabel = t('mrMetadata.assignedReviewers');
    const availableLabel = t('mrMetadata.availableReviewers');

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
          assigned={assigned}
          available={available}
          assignedLabel={assignedLabel}
          availableLabel={availableLabel}
          search={model.search}
          onSearch={(value) => model.setSearch(value)}
          autoFocusInput={model.focusPickerInput}
          header={
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-semibold text-sm">{t('review.reviewers')}</h4>
              <span className="rounded-md bg-[var(--glass-hover)] px-2 py-0.5 text-fg-muted text-xs tabular-nums">
                {t('mrMetadata.reviewerCount', {
                  total: model.reviewers.length,
                })}
              </span>
            </div>
          }
          footer={
            <>
              {failed ? (
                <p
                  role="alert"
                  className="px-2 py-1 text-[var(--color-danger-fg)] text-sm"
                >
                  {failed instanceof Error
                    ? failed.message
                    : t('mrMetadata.loadError')}
                  <button
                    type="button"
                    className="ml-2 text-fg-link underline"
                    onClick={() => void candidates.refetch()}
                  >
                    {t('common.retry')}
                  </button>
                </p>
              ) : loading ? (
                <p role="status" className="px-2 py-1 text-fg-muted text-sm">
                  {t('common.loading')}
                </p>
              ) : (
                !available.length && (
                  <p className="px-2 py-1 text-fg-muted text-sm">
                    {t('mrMetadata.noMatches')}
                  </p>
                )
              )}
              {fromProject && !loading && candidates.hasNextPage && (
                <button
                  type="button"
                  className="glass-control mt-1 w-full rounded-lg px-3 py-1.5 text-sm"
                  disabled={candidates.isFetchingNextPage}
                  onClick={() => void candidates.fetchNextPage()}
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
              className="max-h-14 overflow-y-auto whitespace-pre-line text-[var(--color-danger-fg)] text-xs"
            >
              {model.errorMessage}
            </p>
          )}
          {model.rereviewNotice && (
            <p role="status" className="text-fg-muted text-xs">
              {model.rereviewNotice}
            </p>
          )}
        </UserMultiselect>
      </MetadataPopup>
    );
  },
);
