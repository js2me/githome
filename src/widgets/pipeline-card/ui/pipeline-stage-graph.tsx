import { ChevronLeft, ChevronRight } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { pipelineJobAction } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { PipelineGraphVM } from '../model/graph/graph-view';
import { PipelineDependencyLines } from './graph/pipeline-dependency-lines';
import { PipelineJobItem } from './graph/pipeline-job-item';
import { PipelineRelationCard } from './graph/pipeline-relation-card';
import { PipelineJobAction } from './pipeline-job-action';
import './stage-graph.css';

export const PipelineStageGraph = withPropsViewModel(
  PipelineGraphVM,
  ({ model: graph }) => {
    const { details: model, detailsId } = graph.payload;
    const { dependencyView, highlighted } = graph;
    const controls = model.jobControls;
    const { upstream, downstream, visibleJobIds: visible } = model;

    return (
      <div className="min-w-0 space-y-2">
        {model.projectId != null && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <div
              role="group"
              aria-label={t('pipelines.groupJobs')}
              className="flex flex-wrap items-center gap-2"
            >
              <span className="font-semibold">{t('pipelines.groupJobs')}</span>
              <div className="pipeline-graph-view-toggle">
                <button
                  type="button"
                  aria-pressed={!dependencyView}
                  onClick={() => model.selectGraphView('stage')}
                >
                  {t('pipelines.stage')}
                </button>
                <button
                  type="button"
                  aria-pressed={dependencyView}
                  disabled={!model.graphMetadata.data?.stageOrder.length}
                  onClick={() => model.selectGraphView('dependencies')}
                >
                  {t('pipelines.jobDependencies')}
                </button>
              </div>
            </div>
            {dependencyView && (
              <label className="flex items-center gap-2">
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
              <div className="ms-auto flex gap-1">
                <button
                  type="button"
                  className="glass-control grid size-8 place-items-center rounded-md disabled:opacity-40"
                  aria-label={t('pipelines.scrollGraphLeft')}
                  disabled={!graph.previous}
                  onClick={() => graph.scrollBy(-1)}
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className="glass-control grid size-8 place-items-center rounded-md disabled:opacity-40"
                  aria-label={t('pipelines.scrollGraphRight')}
                  disabled={!graph.next}
                  onClick={() => graph.scrollBy(1)}
                >
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>
            )}
          </div>
        )}
        <div
          ref={graph.viewport}
          onScroll={graph.measureScroll}
          className="pipeline-graph"
          role="region"
          aria-label={t(
            dependencyView
              ? 'pipelines.jobDependencies'
              : 'pipelines.stageGraph',
          )}
          tabIndex={0}
        >
          <div
            ref={graph.canvas}
            className="pipeline-graph-content"
            data-view={model.graphView}
            onMouseOver={
              dependencyView ? (event) => graph.hover(event.target) : undefined
            }
            onMouseLeave={dependencyView ? () => graph.hover(null) : undefined}
            onFocus={
              dependencyView ? (event) => graph.focus(event.target) : undefined
            }
            onBlur={
              dependencyView
                ? (event) => graph.focus(event.relatedTarget)
                : undefined
            }
          >
            {upstream && (
              <section className="pipeline-graph-relations">
                <h3>{t('pipelines.upstream')}</h3>
                <PipelineRelationCard
                  details={model}
                  pipeline={upstream}
                  name={upstream.job_name}
                  upstream
                />
              </section>
            )}
            {dependencyView ? (
              <>
                {model.dependencyLayout.columns.map((column, index) => {
                  const jobs = column.filter(({ id }) => visible.has(id));
                  return (
                    jobs.length > 0 && (
                      <section
                        key={column[0].id}
                        className="pipeline-graph-stage pipeline-graph-dependency-stage"
                        aria-label={t('pipelines.dependencyColumn', {
                          number: index + 1,
                        })}
                      >
                        <ul>
                          {jobs.map((job) => (
                            <PipelineJobItem
                              key={job.id}
                              model={model}
                              job={job}
                              detailsId={detailsId}
                              highlighted={highlighted.has(job.id)}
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
                const jobs = allJobs.filter(({ id }) => visible.has(id));
                if (!jobs.length) return null;
                const manualJobs = controls
                  ? jobs.filter(
                      (job) =>
                        controls.pendingAction(job.id) === 'play' ||
                        (job.status === 'manual' &&
                          pipelineJobAction(
                            job,
                            controls.allowStatusFallback,
                          ) === 'play'),
                    )
                  : [];
                const playable = manualJobs.filter(
                  (job) => !controls?.pendingAction(job.id),
                );
                const stageAction =
                  model.graphMetadata.data?.stageActions[stage];
                return (
                  <section key={stage} className="pipeline-graph-stage">
                    <div className="pipeline-graph-stage-header">
                      <h3>{stage}</h3>
                      {controls &&
                        stageAction !== null &&
                        !model.hasJobFilter &&
                        manualJobs.length > 0 && (
                          <PipelineJobAction
                            action="play"
                            target={{ stage }}
                            busy={playable.length === 0}
                            disabled={controls.blocked || playable.length === 0}
                            onRun={() => void controls.run(playable)}
                          />
                        )}
                    </div>
                    <ul>
                      {jobs.map((job) => (
                        <PipelineJobItem
                          key={job.id}
                          model={model}
                          job={job}
                          detailsId={detailsId}
                        />
                      ))}
                    </ul>
                  </section>
                );
              })
            )}
            {downstream.length > 0 && (
              <section className="pipeline-graph-relations">
                <h3>{t('pipelines.downstream')}</h3>
                {downstream.map(({ name, pipeline }) => (
                  <PipelineRelationCard
                    key={`${name}/${pipeline.id}`}
                    details={model}
                    name={name}
                    pipeline={pipeline}
                  />
                ))}
              </section>
            )}
          </div>
        </div>
      </div>
    );
  },
);
