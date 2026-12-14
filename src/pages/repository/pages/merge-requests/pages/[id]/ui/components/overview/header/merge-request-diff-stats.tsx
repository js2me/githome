import { FileCode } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { MergeRequestGitDiff } from '@/features/merge-requests/model/mr-git-diff';
import { t } from '@/shared/lib/i18n';

export const MergeRequestDiffStats = observer(
  ({ diff }: { diff: MergeRequestGitDiff }) => {
    const stats = diff.diffStats;
    if (!stats) return null;

    const { files, filesCapped, additions, deletions, partial } = stats;
    return (
      <span className="mr-header-diff-stats inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 whitespace-nowrap font-semibold tabular-nums">
        <FileCode className="size-4 shrink-0" aria-hidden />
        <span>
          {t('review.diffFiles', {
            count: files,
            fileCount: filesCapped ? `${files}+` : files,
          })}
        </span>
        <span className="text-[var(--diff-stats-added)]">+{additions}</span>
        <span className="text-[var(--diff-stats-removed)]">−{deletions}</span>
        {diff.showingPreviousDiff && (
          <span className="rounded bg-canvas-muted px-1.5 py-0.5 font-medium min-[851px]:hidden">
            {t('connection.savedDiff')}
          </span>
        )}
        {partial && (
          <span
            className="rounded bg-canvas-muted px-1.5 py-0.5 font-medium"
            title={t('review.diffStatsPartial')}
          >
            {t('review.diffStatsIncomplete')}
          </span>
        )}
      </span>
    );
  },
);
