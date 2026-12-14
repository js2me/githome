import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { PipelineRunDialog } from '@/widgets/pipeline-card/ui/components/dialogs/pipeline-run-dialog';
import { PipelineStatusButton } from '@/widgets/pipeline-card/ui/components/overview/pipeline-status-button';
import { PipelineSummaryCard } from '@/widgets/pipeline-card/ui/components/overview/pipeline-summary-card';
import { TagPipelineVM } from '../../model/tag-pipeline';

export const TagPipeline = withPropsViewModel(
  TagPipelineVM,
  ({ model, project, variant }) => {
    const { pipeline, selected, query } = model;
    const unavailable = query.error
      ? t('pipelines.statusUnavailable')
      : undefined;
    return (
      <>
        {variant === 'compact' ? (
          <div ref={model.bindIndicator} className="min-h-5">
            {pipeline ? (
              <PipelineStatusButton
                pipeline={pipeline}
                onOpen={model.open}
                plain
              />
            ) : (
              <span className="text-fg-muted text-xs" title={unavailable}>
                {query.isLoading ? '…' : '—'}
              </span>
            )}
          </div>
        ) : pipeline ? (
          <PipelineSummaryCard
            card={{
              key: String(pipeline.id),
              id: pipeline.id,
              name: t('versions.tagPipeline'),
              status: pipeline.status,
              href: pipeline.web_url,
              sha: pipeline.sha,
              commitFilesHref: model.commitFilesHref,
              open: model.open,
            }}
            pipeline={pipeline}
            stageSummary={model.stageSummary.data}
          />
        ) : (
          <p className="text-fg-muted text-xs" role="status">
            {unavailable ??
              t(query.isLoading ? 'common.loading' : 'versions.noTagPipeline')}
          </p>
        )}
        {selected && (
          <PipelineRunDialog
            projectId={project.id}
            projectPath={project.path_with_namespace}
            permissions={project.permissions}
            lookupProject={!project.permissions}
            pipelineId={selected.id}
            summary={selected}
            labelKey="versions.tagPipeline"
            onRefreshHistory={model.refresh}
            onClose={model.close}
          />
        )}
      </>
    );
  },
);
