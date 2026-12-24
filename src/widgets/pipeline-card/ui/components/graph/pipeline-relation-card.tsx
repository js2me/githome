import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, mergeProps, Show } from 'solid-js';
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
  ({ model }) => {
    const values = mergeProps(
      {
        upstream: false,
      },
      () => model.payload,
    );
    const href = createMemo(() => parseWebUrl(values.pipeline.web_url)?.href);
    const canOpen = () => model.project !== undefined;
    const action = () => model.pending ?? model.action;
    const Chevron = values.upstream ? ChevronLeft : ChevronRight;
    const heading = () =>
      values.pipeline.name ||
      values.name ||
      values.pipeline.project_path ||
      values.pipeline.ref;
    const sameProject = () =>
      (values.pipeline.project_id != null &&
        values.pipeline.project_id === values.details.projectId) ||
      (values.details.projectPath &&
        values.pipeline.project_path === values.details.projectPath);
    const child = () =>
      !values.upstream &&
      (values.pipeline.source === 'parent_pipeline' ||
        (values.pipeline.source == null && sameProject()));
    const title = (
      <>
        <PipelineStatus status={values.pipeline.status} iconOnly compact />
        <span class="min-w-0 font-semibold [overflow-wrap:anywhere]">
          {heading()}
        </span>
      </>
    );
    return (
      <li class="pipeline-relation">
        <div class="pipeline-relation-row">
          {canOpen() ? (
            <button
              type="button"
              class="pipeline-relation-title pipeline-relation-link"
              aria-label={`${t('pipelines.openPipeline', {
                v1: values.pipeline.id,
              })} · ${heading()} · ${pipelineStatusLabel(values.pipeline.status)}`}
              onClick={() => values.details.openRelated(values.pipeline)}
            >
              {values.upstream && (
                <Chevron
                  className="size-4 shrink-0 text-fg-muted"
                  aria-hidden="true"
                />
              )}
              {title}
              {!values.upstream && (
                <Chevron
                  className="size-4 shrink-0 text-fg-muted"
                  aria-hidden="true"
                />
              )}
            </button>
          ) : (
            <div class="pipeline-relation-title">{title}</div>
          )}
          <div class="pipeline-relation-meta">
            <span>#{values.pipeline.id}</span>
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
            <Show when={action()}>
              {(jobAction) => (
                <PipelineJobAction
                  action={jobAction()}
                  target={{
                    pipeline: values.pipeline.id,
                  }}
                  busy={Boolean(model.pending)}
                  disabled={Boolean(model.pending)}
                  onRun={() => void model.runAction()}
                />
              )}
            </Show>
          </div>
        </div>
        {!!values.name && values.name !== heading() && (
          <p class="truncate text-fg-muted text-xs" title={values.name}>
            {values.name}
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
