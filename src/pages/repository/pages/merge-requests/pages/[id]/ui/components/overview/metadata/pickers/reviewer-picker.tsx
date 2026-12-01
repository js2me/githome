import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';
import { ApprovalRuleFilter } from './approval-rule-filter';
import { MetadataPopup } from './metadata-popup';
import { ReviewerOption } from './reviewer-option';

export const ReviewerPicker = observer(
  ({ model }: { model: MrMetadataEditor }) => {
    const candidates = model.reviewerCandidates;
    const options = model.field === 'reviewers' ? model.usersToShow : [];
    const rule = model.selectedRule;
    const self = model.profile.data;
    const showCandidates = !rule;
    return (
      <MetadataPopup
        field="reviewers"
        model={model}
        label={t('mrMetadata.addReviewers')}
      >
        {model.errorMessage && (
          <p
            role="alert"
            className="whitespace-pre-line text-[var(--color-danger-fg)] text-sm"
          >
            {model.errorMessage}
          </p>
        )}
        {model.rereviewNotice && (
          <p role="status" className="text-fg-muted text-sm">
            {model.rereviewNotice}
          </p>
        )}
        <input
          ref={model.focusPickerInput}
          type="search"
          className="glass-input w-full rounded-lg px-2 py-1.5 text-sm"
          aria-label={t('mrMetadata.searchUsers')}
          placeholder={t('mrMetadata.searchUsers')}
          value={model.search}
          onChange={(event) => model.setSearch(event.currentTarget.value)}
        />
        <ApprovalRuleFilter model={model} />
        {self &&
          !model.hasReviewer(self.id) &&
          (!rule ||
            rule.eligible_approvers?.some((user) => user.id === self.id)) && (
            <button
              type="button"
              className="glass-control rounded-lg px-3 py-1.5 text-sm"
              disabled={model.busy || !model.canUpdate}
              onClick={() => void model.toggleReviewer(self)}
            >
              {t('mrMetadata.assignMe')}
            </button>
          )}
        {showCandidates && candidates.error && (
          <p role="alert" className="text-[var(--color-danger-fg)] text-sm">
            {candidates.error instanceof Error
              ? candidates.error.message
              : t('mrMetadata.loadError')}
            <button
              type="button"
              className="ml-2 text-fg-link underline"
              onClick={() => void candidates.refetch()}
            >
              {t('common.retry')}
            </button>
          </p>
        )}
        {showCandidates && candidates.isLoading ? (
          <p role="status" className="text-fg-muted text-sm">
            {t('common.loading')}
          </p>
        ) : (
          (!showCandidates || !candidates.error) &&
          !options.length && (
            <p className="text-fg-muted text-sm">{t('mrMetadata.noMatches')}</p>
          )
        )}
        <ul aria-busy={model.busy} className="grid gap-1">
          {options.map((user) => (
            <ReviewerOption key={user.id} user={user} model={model} />
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          {showCandidates && candidates.hasNextPage && (
            <button
              type="button"
              className="glass-control rounded-lg px-3 py-1.5 text-sm"
              disabled={candidates.isFetchingNextPage}
              onClick={() => void candidates.fetchNextPage()}
            >
              {t('mrMetadata.loadMore')}
            </button>
          )}
        </div>
      </MetadataPopup>
    );
  },
);
