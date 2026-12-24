import { getDiffFileElementId } from '@/shared/lib/diff/diff-search';
import { t } from '@/shared/lib/i18n';
import { Check } from '@/shared/lib/solid/icons';
import type { FileGitDiff } from '../../../model/file-git-diff';
export const ReviewedDiffStack = (_props: { files: FileGitDiff[] }) => {
  return (
    <details class="git-diff-reviewed-stack" data-diff-reviewed-stack="">
      <summary
        aria-controls={_props.files
          .map((file) => getDiffFileElementId(file.fileKey))
          .join(' ')}
        class="git-diff-reviewed-stack__summary"
      >
        <span class="git-diff-reviewed-stack__chevron" aria-hidden="true" />
        <span class="git-diff-reviewed-stack__mark" aria-hidden="true">
          <Check className="size-3.5" />
        </span>
        <span>{t('diff.reviewedFiles')}</span>
        <span class="rounded-full bg-black/5 px-2 py-0.5 text-xs tabular-nums dark:bg-white/10">
          {_props.files.length}
        </span>
      </summary>
    </details>
  );
};
