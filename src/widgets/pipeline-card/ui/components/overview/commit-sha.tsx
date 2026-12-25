import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { CopyButton } from '@/shared/ui/copy-button/ui';
export const PipelineCommitSha = (props: { sha: string; href?: string }) => {
  return (
    <span class="relative inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
      <CommitFilesLink sha={props.sha} href={props.href} />
      <For each={[props.sha]}>
        {() => (
          <CopyButton
            value={props.sha}
            label={t('pipelines.copyCommitSha')}
            iconOnly
            className="glass-control grid size-5 place-items-center rounded border border-[var(--glass-border)]"
          />
        )}
      </For>
    </span>
  );
};
