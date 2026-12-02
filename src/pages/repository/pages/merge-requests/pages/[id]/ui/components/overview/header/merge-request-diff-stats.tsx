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
      <span
        className="mr-header-diff-stats inline-flex items-center gap-2 whitespace-nowrap font-semibold tabular-nums"
        title={partial ? t('review.diffStatsPartial') : undefined}
      >
        <FileCode className="size-4 shrink-0" aria-hidden />
        <span>
          {t('review.diffFiles', {
            count: files,
            fileCount: filesCapped ? `${files}+` : files,
          })}
        </span>
        <span className="text-[var(--diff-stats-added)]">
          +{additions}
          {partial && '…'}
        </span>
        <span className="text-[var(--diff-stats-removed)]">
          −{deletions}
          {partial && '…'}
        </span>
      </span>
    );
  },
);
