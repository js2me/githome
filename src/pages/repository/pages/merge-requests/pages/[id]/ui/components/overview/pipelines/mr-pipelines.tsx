import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { gitlabCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import { PipelineRunDialog } from '@/widgets/pipeline-card/ui/components/dialogs/pipeline-run-dialog';
import { PipelineHistory } from '@/widgets/pipeline-card/ui/components/overview/history';
import { PipelinesSection } from '@/widgets/pipeline-card/ui/components/overview/section';
import { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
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
export const MrPipelines = () => {
  const model = useViewModel(MergeRequestDetailVM);

  const manager = model.pipelines;

  const sameProject = () =>
    manager.selected?.projectId === model.markdownScope.projectId;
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
      cards={manager.visibleCards.map(item)}
      renderCard={(card, index) => {
        const entry = manager.visibleCards[index];
        return (
          <MrPipelineCard
            card={card}
            pipeline={entry.pipeline}
            stageSummary={manager.stageSummaryFor(entry)}
            environments={
              card.key ===
              (manager.environmentPipeline &&
                pipelineSelectionKey(manager.environmentPipeline))
                ? manager.environments
                : undefined
            }
          />
        );
      }}
      loading={manager.historyLoading}
      empty={!manager.history.length && !manager.unavailable}
      error={manager.hasError}
    >
      {!manager.history.length && !manager.hasError && manager.unavailable && (
        <p class="text-fg-muted text-xs">{t('connection.notSaved')}</p>
      )}
      {manager.selected && (
        <PipelineRunDialog
          projectId={manager.selected.projectId}
          projectPath={
            sameProject() ? model.markdownScope.projectPath : undefined
          }
          permissions={
            sameProject()
              ? model.parentViewModel.project?.permissions
              : undefined
          }
          lookupProject={
            !sameProject() || model.parentViewModel.project?.permissions == null
          }
          pipelineId={manager.selected.pipeline.id}
          summary={manager.selected.pipeline}
          labelKey={pipelineKindLabel(manager.selected.kind)}
          heading={t('pipelines.mrPipelineManager', {
            id: model.parentViewModel.mergeRequestIid,
          })}
          history={
            <PipelineHistory
              items={manager.history.map(item)}
              selection={pipelineSelectionKey(manager.selected)}
              loading={manager.historyLoading}
              error={manager.hasError}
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
};
