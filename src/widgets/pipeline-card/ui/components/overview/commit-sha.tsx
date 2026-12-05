import { t } from '@/shared/lib/i18n';
import { PipelineCopyButton } from '../copy-button';

export const PipelineCommitSha = ({ sha }: { sha: string }) => (
  <PipelineCopyButton
    key={sha}
    value={sha}
    label={t('pipelines.copyCommitSha')}
    compactLabel={sha.slice(0, 8)}
    className="glass-control relative inline-flex shrink-0 rounded border border-[var(--glass-border)] px-1 py-1 font-mono leading-none"
  />
);
