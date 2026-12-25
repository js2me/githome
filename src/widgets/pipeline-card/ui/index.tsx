import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { ArrowUpRightFromSquare, ChevronRight } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
export const PipelineCard = (props: {
  id: number;
  label: string;
  status: string;
  href?: string;
  onOpen: () => void;
  provider?: 'github' | 'gitlab';
}) => {
  return (
    <section
      class="min-w-0 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-control)]"
      aria-label={props.label}
    >
      <div class="flex min-w-0 flex-wrap items-center gap-x-2 px-2.5 py-0.5">
        <span class="min-w-0 font-semibold text-fg-default text-xs">
          {props.label}
        </span>
        {props.href && props.provider === 'github' ? (
          <a
            class="inline-flex shrink-0 items-center gap-1 rounded-sm py-1 font-mono text-fg-link text-xs hover:underline"
            href={props.href}
            target="_blank"
            rel="noreferrer"
            aria-label={t('pipelines.openPipelineInGithub', {
              v1: props.id,
            })}
          >
            #{props.id}
            <ArrowUpRightFromSquare className="size-3" aria-hidden="true" />
          </a>
        ) : (
          <span class="shrink-0 font-mono text-fg-muted text-xs">
            #{props.id}
          </span>
        )}
        {props.href && props.provider !== 'github' && (
          <CopyButton
            className="glass-control grid size-6 shrink-0 place-items-center rounded-md"
            value={props.href}
            iconOnly
          />
        )}
        <button
          class="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 text-left hover:bg-[var(--glass-hover)]"
          type="button"
          aria-haspopup="dialog"
          aria-label={t('pipelines.openPipelineDetails', {
            v1: props.id,
            v2: pipelineStatusLabel(props.status),
          })}
          onClick={props.onOpen}
        >
          <PipelineStatus status={props.status} />
          <ChevronRight
            className="size-3.5 shrink-0 text-fg-muted"
            aria-hidden="true"
          />
        </button>
      </div>
    </section>
  );
};
