import {
  ArrowUpRightFromSquare,
  ChevronLeft,
  ChevronRight,
} from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { PipelineRelationCardVM } from '../../model/pipeline-relation-card';
import { PipelineJobAction } from '../pipeline-job-action';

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
    return (
      <div className="pipeline-graph-relation">
        <div className="min-w-0 grow">
          <div className="flex items-center gap-2">
            <PipelineStatus status={pipeline.status} iconOnly />
            <span className="min-w-0 truncate font-semibold" title={heading}>
              {heading}
            </span>
          </div>
          {href ? (
            <a
              className="inline-flex items-center gap-1 text-fg-link hover:underline"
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
          {!!name && name !== heading && (
            <p className="truncate text-fg-muted" title={name}>
              {name}
            </p>
          )}
          {child && (
            <span className="pipeline-graph-relation-kind">
              {t('pipelines.childPipeline')}
            </span>
          )}
          {model.error && (
            <p
              role="alert"
              className="text-[var(--color-danger-fg)] text-xs [overflow-wrap:anywhere]"
            >
              {model.error}
            </p>
          )}
        </div>
        {action && (
          <PipelineJobAction
            action={action}
            target={{ pipeline: pipeline.id }}
            busy={Boolean(model.pending)}
            disabled={Boolean(model.pending)}
            onRun={() => void model.runAction()}
          />
        )}
        {canOpen && (
          <button
            type="button"
            className="glass-control grid min-h-9 w-8 shrink-0 place-items-center rounded-md"
            aria-label={t('pipelines.openPipeline', { v1: pipeline.id })}
            onClick={() => details.openRelated(pipeline)}
          >
            <Chevron className="size-4" aria-hidden />
          </button>
        )}
      </div>
    );
  },
);
