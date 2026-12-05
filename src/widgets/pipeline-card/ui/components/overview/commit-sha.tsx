import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { PipelineCopyButton } from '../copy-button';

export const PipelineCommitSha = ({
  sha,
  href,
}: {
  sha: string;
  href?: string;
}) => (
  <span className="relative inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
    <CommitFilesLink sha={sha} href={href} />
    <PipelineCopyButton
      key={sha}
      value={sha}
      label={t('pipelines.copyCommitSha')}
      iconOnly
      className="glass-control grid size-5 place-items-center rounded border border-[var(--glass-border)]"
    />
  </span>
);
