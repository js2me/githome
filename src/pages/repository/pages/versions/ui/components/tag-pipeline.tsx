import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { PipelineRunDialog } from '@/widgets/pipeline-card/ui/components/dialogs/pipeline-run-dialog';
import { PipelineStatusButton } from '@/widgets/pipeline-card/ui/components/overview/pipeline-status-button';
import { PipelineSummaryCard } from '@/widgets/pipeline-card/ui/components/overview/pipeline-summary-card';
import { TagPipelineVM } from '../../model/tag-pipeline';
export const TagPipeline = withPropsViewModel(TagPipelineVM, (_props) => {
  const model = _props.model;
  const unavailable = derived(() =>
    model.query.error ? t('pipelines.statusUnavailable') : undefined,
  );
  return (
    <>
      {_props.variant === 'compact' ? (
        <div
          ref={(element) => bindElement(element, () => model.bindIndicator)}
          class="min-h-5"
        >
          {model.pipeline ? (
            <PipelineStatusButton
              pipeline={model.pipeline}
              onOpen={model.open}
              plain
            />
          ) : (
            <span class="text-fg-muted text-xs" title={unavailable.value}>
              {model.query.isLoading ? '…' : '—'}
            </span>
          )}
        </div>
      ) : model.pipeline ? (
        <PipelineSummaryCard
          card={{
            key: String(model.pipeline.id),
            id: model.pipeline.id,
            name: t('versions.tagPipeline'),
            status: model.pipeline.status,
            href: model.pipeline.web_url,
            sha: model.pipeline.sha,
            commitFilesHref: model.commitFilesHref,
            open: model.open,
          }}
          pipeline={model.pipeline}
          stageSummary={model.stageSummary.data}
        />
      ) : (
        <p class="text-fg-muted text-xs" role="status">
          {unavailable.value ??
            t(
              model.query.isLoading
                ? 'common.loading'
                : 'versions.noTagPipeline',
            )}
        </p>
      )}
      {model.selected && (
        <PipelineRunDialog
          projectId={_props.project.id}
          projectPath={_props.project.path_with_namespace}
          permissions={_props.project.permissions}
          lookupProject={!_props.project.permissions}
          pipelineId={model.selected.id}
          summary={model.selected}
          labelKey="versions.tagPipeline"
          onRefreshHistory={model.refresh}
          onClose={model.close}
        />
      )}
    </>
  );
});
