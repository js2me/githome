import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { ChevronLeft, ChevronRight } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { PipelineRelationCardVM } from '../../../model/pipeline-relation-card';
import { PipelineJobAction } from '../jobs/pipeline-job-action';
export const PipelineRelationCard = withPropsViewModel(
  PipelineRelationCardVM,
  (props) => {
    const model = props.model;
    const href = createMemo(() => parseWebUrl(props.pipeline.web_url)?.href);
    const heading = () =>
      props.pipeline.name ||
      props.name ||
      props.pipeline.project_path ||
      props.pipeline.ref;
    const sameProject = () =>
      (props.pipeline.project_id != null &&
        props.pipeline.project_id === props.details.projectId) ||
      (props.details.projectPath &&
        props.pipeline.project_path === props.details.projectPath);
    const child = () =>
      !props.upstream &&
      (props.pipeline.source === 'parent_pipeline' ||
        (props.pipeline.source == null && sameProject()));
    const title = (
      <>
        <PipelineStatus status={props.pipeline.status} iconOnly compact />
        <span class="min-w-0 font-semibold [overflow-wrap:anywhere]">
          {heading()}
        </span>
      </>
    );
    return (
      <li class="pipeline-relation">
        <div class="pipeline-relation-row">
          {model.project !== undefined ? (
            <button
              type="button"
              class="pipeline-relation-title pipeline-relation-link"
              aria-label={`${t('pipelines.openPipeline', {
                v1: props.pipeline.id,
              })} · ${heading()} · ${pipelineStatusLabel(props.pipeline.status)}`}
              onClick={() => props.details.openRelated(props.pipeline)}
            >
              {props.upstream && (
                <ChevronLeft
                  className="size-4 shrink-0 text-fg-muted"
                  aria-hidden="true"
                />
              )}
              {title}
              {!props.upstream && (
                <ChevronRight
                  className="size-4 shrink-0 text-fg-muted"
                  aria-hidden="true"
                />
              )}
            </button>
          ) : (
            <div class="pipeline-relation-title">{title}</div>
          )}
          <div class="pipeline-relation-meta">
            <span>#{props.pipeline.id}</span>
            <Show when={href()}>
              {(link) => (
                <CopyButton
                  className="glass-control grid size-7 place-items-center rounded-md"
                  value={link()}
                  iconOnly
                />
              )}
            </Show>
            {child() && <span>{t('pipelines.childPipeline')}</span>}
            <Show when={model.pending ?? model.action}>
              {(jobAction) => (
                <PipelineJobAction
                  action={jobAction()}
                  target={{
                    pipeline: props.pipeline.id,
                  }}
                  busy={Boolean(model.pending)}
                  disabled={Boolean(model.pending)}
                  onRun={() => void model.runAction()}
                />
              )}
            </Show>
          </div>
        </div>
        {!!props.name && props.name !== heading() && (
          <p class="truncate text-fg-muted text-xs" title={props.name}>
            {props.name}
          </p>
        )}
        {model.error && (
          <p
            role="alert"
            class="text-[var(--color-danger-fg)] text-xs [overflow-wrap:anywhere]"
          >
            {model.error}
          </p>
        )}
      </li>
    );
  },
);
