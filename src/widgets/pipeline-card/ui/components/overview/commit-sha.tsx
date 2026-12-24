import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { CopyButton } from '@/shared/ui/copy-button/ui';
export const PipelineCommitSha = (_props: { sha: string; href?: string }) => {
  return (
    <span class="relative inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
      <CommitFilesLink sha={_props.sha} href={_props.href} />
      <For each={[_props.sha]}>
        {() => (
          <CopyButton
            value={_props.sha}
            label={t('pipelines.copyCommitSha')}
            iconOnly
            className="glass-control grid size-5 place-items-center rounded border border-[var(--glass-border)]"
          />
        )}
      </For>
    </span>
  );
};
