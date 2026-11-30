import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { PipelineRunDialog } from '@/widgets/pipeline-card';
import { PipelineHistory } from '@/widgets/pipeline-card/overview/history';
import { PipelinesSection } from '@/widgets/pipeline-card/overview/section';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import {
  pipelineSelectionKey,
  type SelectedPipeline,
} from '../../../../model/pipelines/select-pipelines';

const pipelineKindLabel = (kind: SelectedPipeline['kind']) =>
  kind === 'mr'
    ? 'pipelines.mrPipeline'
    : kind === 'branch'
      ? 'pipelines.branchPipeline'
      : 'pipelines.pipeline2';

export const MrPipelines = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const manager = model.pipelines;
    const { selected, cards, history, hasError, historyLoading } = manager;
    const visibleCards = cards.length ? cards : history.slice(0, 1);
    const project = model.parentViewModel.project;
    const sameProject = selected?.projectId === model.markdownScope.projectId;
    const item = (entry: SelectedPipeline) => ({
      key: pipelineSelectionKey(entry),
      id: entry.pipeline.id,
      status: entry.pipeline.status,
      href: entry.pipeline.web_url,
      sha: entry.pipeline.sha,
      name: t(pipelineKindLabel(entry.kind)),
      open: () => manager.open(entry),
    });
    return (
      <PipelinesSection
        cards={visibleCards.map(item)}
        loading={historyLoading}
        empty={!history.length}
        error={hasError}
      >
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
            history={
              <PipelineHistory
                items={history.map(item)}
                selection={pipelineSelectionKey(selected)}
                loading={historyLoading}
                error={hasError}
                hasMore={manager.hasMore}
                refreshing={manager.refreshing}
                onLoadMore={manager.loadMore}
              />
            }
            historyRefreshing={manager.refreshing}
            onRefreshHistory={manager.refresh}
            onClose={manager.close}
          />
        )}
      </PipelinesSection>
    );
  },
);
