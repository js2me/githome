import { t } from '@/shared/lib/i18n';
import { gitlabCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import { derived } from '@/shared/lib/solid/dom';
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
export const MrPipelines = ({ model }: { model: MergeRequestDetailVM }) => {
  const manager = derived(() => model.pipelines);
  const environmentKey = derived(
    () =>
      manager.value.environmentPipeline &&
      pipelineSelectionKey(manager.value.environmentPipeline),
  );
  const project = derived(() => model.parentViewModel.project);
  const sameProject = derived(
    () => manager.value.selected?.projectId === model.markdownScope.projectId,
  );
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
    open: () => manager.value.open(entry),
  });
  return (
    <PipelinesSection
      cards={manager.value.visibleCards.map(item)}
      renderCard={(card, index) => (
        <MrPipelineCard
          card={card}
          pipeline={manager.value.visibleCards[index].pipeline}
          stageSummary={manager.value.stageSummaryFor(
            manager.value.visibleCards[index],
          )}
          environments={
            card.key === environmentKey.value
              ? manager.value.environments
              : undefined
          }
        />
      )}
      loading={manager.value.historyLoading}
      empty={!manager.value.history.length && !manager.value.unavailable}
      error={manager.value.hasError}
    >
      {!manager.value.history.length &&
        !manager.value.hasError &&
        manager.value.unavailable && (
          <p class="text-fg-muted text-xs">{t('connection.notSaved')}</p>
        )}
      {manager.value.selected && (
        <PipelineRunDialog
          projectId={manager.value.selected.projectId}
          projectPath={
            sameProject.value ? model.markdownScope.projectPath : undefined
          }
          permissions={
            sameProject.value ? project.value?.permissions : undefined
          }
          lookupProject={
            !sameProject.value || project.value?.permissions == null
          }
          pipelineId={manager.value.selected.pipeline.id}
          summary={manager.value.selected.pipeline}
          labelKey={pipelineKindLabel(manager.value.selected.kind)}
          heading={t('pipelines.mrPipelineManager', {
            id: model.parentViewModel.mergeRequestIid,
          })}
          history={
            <PipelineHistory
              items={manager.value.history.map(item)}
              selection={pipelineSelectionKey(manager.value.selected)}
              loading={manager.value.historyLoading}
              error={manager.value.hasError}
              hasMore={manager.value.hasMore}
              refreshing={manager.value.refreshing}
              onLoadMore={manager.value.loadMore}
            />
          }
          historyRefreshing={manager.value.refreshing}
          onRefreshHistory={manager.value.refresh}
          onClose={manager.value.close}
        />
      )}
    </PipelinesSection>
  );
};
