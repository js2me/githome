import { withPropsViewModel } from 'mobx-view-model-solid';
import { pipelineJobAction } from '@/entities/gitlab-pipelines/model/pipeline-job-action';
import type { GitLabJobDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronLeft, ChevronRight } from '@/shared/lib/solid/icons';
import { PipelineGraphVM } from '../../model/graph/graph-view';
import { PipelineDependencyLines } from './graph/pipeline-dependency-lines';
import { PipelineJobItem } from './graph/pipeline-job-item';
import { PipelineJobAction } from './jobs/pipeline-job-action';
import '../stage-graph.css';
export const PipelineStageGraph = withPropsViewModel(
  PipelineGraphVM,
  ({ model: graph }) => {
    const model = graph.payload.details;

    return (
      <div class="min-w-0 space-y-2">
        {model.projectId != null && (
          <div class="flex flex-wrap items-center gap-2 text-sm">
            <div
              role="group"
              aria-label={t('pipelines.groupJobs')}
              class="flex flex-wrap items-center gap-2"
            >
              <div class="pipeline-graph-view-toggle">
                <button
                  type="button"
                  aria-pressed={!graph.dependencyView}
                  onClick={() => model.selectGraphView('stage')}
                >
                  {t('pipelines.stage')}
                </button>
                <button
                  type="button"
                  aria-pressed={graph.dependencyView}
                  disabled={!model.graphMetadata.data?.stageOrder.length}
                  onClick={() => model.selectGraphView('dependencies')}
                >
                  {t('pipelines.jobDependencies')}
                </button>
              </div>
            </div>
            {graph.dependencyView && (
              <label class="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={model.showDependencies}
                  onChange={(event) =>
                    model.setShowDependencies(event.target.checked)
                  }
                />
                {t('pipelines.showDependencies')}
              </label>
            )}
            {(graph.previous || graph.next) && (
              <div class="ms-auto flex gap-1">
                <button
                  type="button"
                  class="glass-control grid size-8 place-items-center rounded-md disabled:opacity-40"
                  aria-label={t('pipelines.scrollGraphLeft')}
                  disabled={!graph.previous}
                  onClick={() => graph.scrollBy(-1)}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="glass-control grid size-8 place-items-center rounded-md disabled:opacity-40"
                  aria-label={t('pipelines.scrollGraphRight')}
                  disabled={!graph.next}
                  onClick={() => graph.scrollBy(1)}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
        <div
          ref={(element) => bindElement(element, () => graph.viewport)}
          onScroll={graph.measureScroll}
          class="pipeline-graph"
          role="region"
          aria-label={t(
            graph.dependencyView
              ? 'pipelines.jobDependencies'
              : 'pipelines.stageGraph',
          )}
          tabIndex={0}
        >
          <div
            ref={(element) => bindElement(element, () => graph.canvas)}
            class="pipeline-graph-content"
            data-view={model.graphView}
            onMouseOver={
              graph.dependencyView
                ? (event) => graph.hover(event.target)
                : undefined
            }
            onMouseLeave={
              graph.dependencyView ? () => graph.hover(null) : undefined
            }
            onFocusIn={
              graph.dependencyView
                ? (event) => graph.focus(event.target)
                : undefined
            }
            onFocusOut={
              graph.dependencyView
                ? (event) => graph.focus(event.relatedTarget)
                : undefined
            }
          >
            {graph.dependencyView ? (
              <>
                {model.dependencyLayout.columns.map((column, index) => {
                  const jobs = column.filter(({ id }) =>
                    model.visibleJobIds.has(id),
                  );
                  return (
                    jobs.length > 0 && (
                      <section
                        class="pipeline-graph-stage pipeline-graph-dependency-stage"
                        aria-label={t('pipelines.dependencyColumn', {
                          number: index + 1,
                        })}
                      >
                        <ul>
                          {jobs.map((job) => (
                            <PipelineJobItem
                              model={model}
                              job={job}
                              highlighted={graph.highlighted.has(job.id)}
                            />
                          ))}
                        </ul>
                      </section>
                    )
                  );
                })}
                <PipelineDependencyLines model={graph} />
              </>
            ) : (
              model.stages.map(({ stage, jobs: allJobs }) => {
                const jobs = allJobs.filter(({ id }) =>
                  model.visibleJobIds.has(id),
                );
                if (!jobs.length) return null;
                const playable: GitLabJobDC[] = [];
                let starting = false;
                if (model.jobControls && !model.hasJobFilter) {
                  for (const job of jobs) {
                    const pending = model.jobControls.pendingAction(job.id);
                    if (pending === 'play') starting = true;
                    // The stage button batches the same play actions as the job buttons.
                    if (
                      !pending &&
                      pipelineJobAction(
                        job,
                        model.jobControls.allowStatusFallback,
                      ) === 'play'
                    )
                      playable.push(job);
                  }
                }
                return (
                  <section class="pipeline-graph-stage">
                    <div class="pipeline-graph-stage-header">
                      <h3>{stage}</h3>
                      {model.jobControls &&
                        (starting || playable.length > 0) && (
                          <PipelineJobAction
                            action="play"
                            target={{
                              stage,
                            }}
                            busy={playable.length === 0}
                            disabled={
                              model.jobControls.blocked || playable.length === 0
                            }
                            onRun={() => void model.jobControls!.run(playable)}
                          />
                        )}
                    </div>
                    <ul>
                      {jobs.map((job) => (
                        <PipelineJobItem model={model} job={job} />
                      ))}
                    </ul>
                  </section>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  },
);
