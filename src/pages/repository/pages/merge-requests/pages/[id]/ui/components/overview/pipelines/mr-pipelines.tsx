import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { gitlabCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import { PipelineRunDialog } from '@/widgets/pipeline-card/ui/components/dialogs/pipeline-run-dialog';
import { PipelineHistory } from '@/widgets/pipeline-card/ui/components/overview/history';
import { PipelinesSection } from '@/widgets/pipeline-card/ui/components/overview/section';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import {
  pipelineSelectionKey,
  type SelectedPipeline,
} from '../../../../model/pipelines/select-pipelines';
import { MrPipelineCard } from './mr-pipeline-card';

const pipelineKindLabel = (kind: SelectedPipeline['kind']) =>
  kind === 'mr'
    ? 'pipelines.mrPipeline'
    : kind === 'branch'
      ? 'pipelines.branchPipeline'
      : 'pipelines.pipeline2';

export const MrPipelines = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const manager = model.pipelines;
    const {
      selected,
      visibleCards,
      environmentPipeline,
      history,
      hasError,
      historyLoading,
    } = manager;
    const environmentKey =
      environmentPipeline && pipelineSelectionKey(environmentPipeline);
    const project = model.parentViewModel.project;
    const sameProject = selected?.projectId === model.markdownScope.projectId;
    const item = (entry: SelectedPipeline) => ({
      key: pipelineSelectionKey(entry),
      id: entry.pipeline.id,
      status: entry.pipeline.status,
      href: entry.pipeline.web_url,
      sha: entry.pipeline.sha,
      commitFilesHref: gitlabCommitFilesHref(
        entry.projectId,
        model.globals.stores.settings.activeId,
        entry.pipeline.sha,
      ),
      projectId: entry.projectId,
      name: t(pipelineKindLabel(entry.kind)),
      open: () => manager.open(entry),
    });
    return (
      <PipelinesSection
        cards={visibleCards.map(item)}
        renderCard={(card, index) => (
          <MrPipelineCard
            card={card}
            pipeline={visibleCards[index].pipeline}
            stageSummary={manager.stageSummaryFor(visibleCards[index])}
            environments={
              card.key === environmentKey ? manager.environments : undefined
            }
          />
        )}
        loading={historyLoading}
        empty={!history.length && !manager.unavailable}
        error={hasError}
      >
        {!history.length && !hasError && manager.unavailable && (
          <p className="text-fg-muted text-xs">{t('connection.notSaved')}</p>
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
