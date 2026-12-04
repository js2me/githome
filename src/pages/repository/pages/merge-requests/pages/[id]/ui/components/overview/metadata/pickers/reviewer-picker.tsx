import { Magnifier } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';
import { ApprovalRuleFilter } from './approval-rule-filter';
import { MetadataPopup } from './metadata-popup';
import { ReviewerOption } from './reviewer-option';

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
    const focusSearch = (element: HTMLElement) =>
      model.focusPickerInput(
        element
          .closest('.mr-reviewer-popup')
          ?.querySelector('input[type="search"]') ?? null,
      );
    const rowButtons = (element: HTMLElement) =>
      Array.from(
        element
          .closest('.mr-reviewer-popup')
          ?.querySelectorAll<HTMLButtonElement>(
            '.mr-reviewer-results button[aria-pressed]:enabled',
          ) ?? [],
      );
    const assignedLabel = t('mrMetadata.assignedReviewers');
    const availableLabel = t('mrMetadata.availableReviewers');

    return (
      <MetadataPopup
        field="reviewers"
        model={model}
        label={t('mrMetadata.addReviewers')}
      >
        <div className="grid shrink-0 gap-2 border-[var(--glass-border)] border-b px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-semibold text-sm">{t('review.reviewers')}</h4>
            <span className="rounded-md bg-[var(--glass-hover)] px-2 py-0.5 text-fg-muted text-xs tabular-nums">
              {t('mrMetadata.reviewerCount', { total: model.reviewers.length })}
            </span>
          </div>
          <div className="relative">
            <Magnifier
              aria-hidden
              className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
            />
            <input
              ref={model.focusPickerInput}
              type="search"
              className="glass-input w-full rounded-lg py-2 ps-8 pe-2 text-sm"
              aria-label={t('mrMetadata.searchUsers')}
              placeholder={t('mrMetadata.searchUsers')}
              value={model.search}
              onChange={(event) => model.setSearch(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowDown') return;
                const first = rowButtons(event.currentTarget)[0];
                if (!first) return;
                event.preventDefault();
                first.focus();
              }}
            />
          </div>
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
        </div>
        <div
          aria-busy={model.busy}
          className="mr-reviewer-results min-h-0 space-y-2 overflow-y-auto overscroll-contain p-2"
          onKeyDown={(event) => {
            const direction =
              event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
            if (!direction || !(event.target instanceof HTMLButtonElement))
              return;
            const buttons = rowButtons(event.currentTarget);
            const index = buttons.indexOf(event.target);
            if (index < 0) return;
            event.preventDefault();
            if (index === 0 && direction === -1)
              focusSearch(event.currentTarget);
            else buttons[index + direction]?.focus();
          }}
        >
          {assigned.length > 0 && (
            <section>
              <h5 className="px-2 pb-1 font-semibold text-fg-muted text-xs">
                {assignedLabel}
              </h5>
              <ul aria-label={assignedLabel} className="grid gap-1">
                {assigned.map((user) => (
                  <ReviewerOption
                    key={user.id}
                    user={user}
                    model={model}
                    onKeyboardToggle={focusSearch}
                  />
                ))}
              </ul>
            </section>
          )}
          <section>
            <h5 className="px-2 pb-1 font-semibold text-fg-muted text-xs">
              {availableLabel}
            </h5>
            {available.length > 0 && (
              <ul aria-label={availableLabel} className="grid gap-1">
                {available.map(({ user, approvalRules }) => (
                  <ReviewerOption
                    key={user.id}
                    user={user}
                    approvalRules={approvalRules}
                    model={model}
                    onKeyboardToggle={focusSearch}
                  />
                ))}
              </ul>
            )}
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
          </section>
        </div>
      </MetadataPopup>
    );
  },
);
