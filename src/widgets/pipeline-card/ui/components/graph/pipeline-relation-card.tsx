import {
  ArrowUpRightFromSquare,
  ChevronLeft,
  ChevronRight,
} from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { PipelineRelationCardVM } from '../../../model/pipeline-relation-card';
import { PipelineJobAction } from '../jobs/pipeline-job-action';

export const PipelineRelationCard = withPropsViewModel(
  PipelineRelationCardVM,
  ({ model }) => {
    const { details, pipeline, name, upstream = false } = model.payload;
    const href = parseWebUrl(pipeline.web_url)?.href;
    const canOpen = model.project !== undefined;
    const action = model.pending ?? model.action;
    const Chevron = upstream ? ChevronLeft : ChevronRight;
    const heading =
      pipeline.name || name || pipeline.project_path || pipeline.ref;
    const sameProject =
      (pipeline.project_id != null &&
        pipeline.project_id === details.projectId) ||
      (details.projectPath && pipeline.project_path === details.projectPath);
    const child =
      !upstream &&
      (pipeline.source === 'parent_pipeline' ||
        (pipeline.source == null && sameProject));
    const title = (
      <>
        <PipelineStatus status={pipeline.status} iconOnly compact />
        <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">
          {heading}
        </span>
      </>
    );

    return (
      <li className="pipeline-relation">
        <div className="pipeline-relation-row">
          {canOpen ? (
            <button
              type="button"
              className="pipeline-relation-title pipeline-relation-link"
              aria-label={`${t('pipelines.openPipeline', { v1: pipeline.id })} · ${heading} · ${pipelineStatusLabel(pipeline.status)}`}
              onClick={() => details.openRelated(pipeline)}
            >
              {upstream && (
                <Chevron
                  className="size-4 shrink-0 text-fg-muted"
                  aria-hidden
                />
              )}
              {title}
              {!upstream && (
                <Chevron
                  className="size-4 shrink-0 text-fg-muted"
                  aria-hidden
                />
              )}
            </button>
          ) : (
            <div className="pipeline-relation-title">{title}</div>
          )}
          <div className="pipeline-relation-meta">
            {href ? (
              <a
                aria-label={t('pipelines.openPipelineInGitlab', {
                  v1: pipeline.id,
                })}
                className="inline-flex min-h-7 items-center gap-1 rounded-sm text-fg-link hover:underline"
                href={href}
                target="_blank"
                rel="noreferrer"
              >
                #{pipeline.id}
                <ArrowUpRightFromSquare className="size-3" aria-hidden />
              </a>
            ) : (
              <span>#{pipeline.id}</span>
            )}
            {child && <span>{t('pipelines.childPipeline')}</span>}
            {action && (
              <PipelineJobAction
                action={action}
                target={{ pipeline: pipeline.id }}
                busy={Boolean(model.pending)}
                disabled={Boolean(model.pending)}
                onRun={() => void model.runAction()}
              />
            )}
          </div>
        </div>
        {!!name && name !== heading && (
          <p className="truncate text-fg-muted text-xs" title={name}>
            {name}
          </p>
        )}
        {model.error && (
          <p
            role="alert"
            className="text-[var(--color-danger-fg)] text-xs [overflow-wrap:anywhere]"
          >
            {model.error}
          </p>
        )}
      </li>
    );
  },
);
