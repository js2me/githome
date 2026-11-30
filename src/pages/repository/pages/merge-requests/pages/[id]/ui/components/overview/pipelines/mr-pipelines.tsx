import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message';
import { PipelineCard, PipelineRunDialog } from '@/widgets/pipeline-card';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { pipelineSelectionKey } from '../../../../model/pipelines/select-pipelines';
import { MrPipelineHistory, pipelineKindLabel } from './mr-pipeline-history';

export const MrPipelines = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const manager = model.pipelines;
    const { selected, cards, history, hasError, historyLoading } = manager;
    const visibleCards = cards.length ? cards : history.slice(0, 1);
    const project = model.parentViewModel.project;
    const sameProject = selected?.projectId === model.markdownScope.projectId;
    return (
      <section className="grid min-w-0 gap-2" aria-labelledby="mr-checks-title">
        <h2
          id="mr-checks-title"
          className="font-semibold text-fg-muted text-sm"
        >
          {t('pipelines.pipelines')}
        </h2>
        {visibleCards.map((item) => (
          <PipelineCard
            key={pipelineSelectionKey(item)}
            id={item.pipeline.id}
            status={item.pipeline.status}
            href={item.pipeline.web_url}
            label={t(pipelineKindLabel(item.kind))}
            onOpen={() => manager.open(item)}
          />
        ))}
        {hasError ? (
          <StatusMessage error>
            {t('pipelines.couldNotLoadAllPipelines')}
          </StatusMessage>
        ) : (
          history.length === 0 && (
            <p className="text-fg-muted text-xs">
              {t(historyLoading ? 'common.loading' : 'workbench.noChecks')}
            </p>
          )
        )}
        {selected && (
          <PipelineRunDialog
            projectId={selected.projectId}
            projectPath={
              sameProject ? model.markdownScope.projectPath : undefined
            }
            permissions={sameProject ? project?.permissions : undefined}
            lookupProject={!sameProject || project?.permissions == null}
            pipelineId={selected.pipeline.id}
            summary={selected.pipeline}
            labelKey={pipelineKindLabel(selected.kind)}
            heading={t('pipelines.mrPipelineManager', {
              id: model.parentViewModel.mergeRequestIid,
            })}
            history={<MrPipelineHistory model={manager} />}
            historyRefreshing={manager.refreshing}
            onRefreshHistory={manager.refresh}
            onClose={manager.close}
          />
        )}
      </section>
    );
  },
);
