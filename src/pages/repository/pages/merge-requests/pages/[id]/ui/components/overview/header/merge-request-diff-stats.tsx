import type { MergeRequestGitDiff } from '@/features/merge-requests/model/mr-git-diff';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { FileCode } from '@/shared/lib/solid/icons';
export const MergeRequestDiffStats = (_props: {
  diff: MergeRequestGitDiff;
}) => {
  const stats = derived(() => _props.diff.diffStats);
  return (
    <>
      {(() => {
        if (!stats.value) return null;
        const { files, filesCapped, additions, deletions, partial } =
          stats.value;
        return (
          <span class="mr-header-diff-stats inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 whitespace-nowrap font-semibold tabular-nums">
            <FileCode className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {t('review.diffFiles', {
                count: files,
                fileCount: filesCapped ? `${files}+` : files,
              })}
            </span>
            <span class="text-[var(--diff-stats-added)]">+{additions}</span>
            <span class="text-[var(--diff-stats-removed)]">−{deletions}</span>
            {_props.diff.showingPreviousDiff && (
              <span class="rounded bg-canvas-muted px-1.5 py-0.5 font-medium min-[851px]:hidden">
                {t('connection.savedDiff')}
              </span>
            )}
            {partial && (
              <span
                class="rounded bg-canvas-muted px-1.5 py-0.5 font-medium"
                title={t('review.diffStatsPartial')}
              >
                {t('review.diffStatsIncomplete')}
              </span>
            )}
          </span>
        );
      })()}
    </>
  );
};
