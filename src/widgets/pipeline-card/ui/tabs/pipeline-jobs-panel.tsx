import { observer } from 'mobx-react-lite';
import { pipelineStatusLabel } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import type { PipelineDetailsDialogVM } from '../../model/details-dialog';
import { PipelineJobItem } from '../graph/pipeline-job-item';
import { PipelineJobDetails } from '../pipeline-job-details';
import { PipelineStageGraph } from '../pipeline-stage-graph';

export const PipelineJobsPanel = observer(({ model, detailsId }: { model: PipelineDetailsDialogVM; detailsId: string }) => {
  const { manager, jobLogSource, moreJobs } = model.payload;
  const { projectId, selectedJob, related } = model;
  const isRelated = Boolean(related.target);
  const gitlab = model.payload.projectId != null;
  const showList = model.tab === 'jobs' || model.tab === 'failed';
  const filteredTotal = model.tabJobs.length;
  const historyError = model.tab === 'jobs' ? model.jobHistory.error?.message : undefined;
  const error = [isRelated ? related.error : model.payload.error, historyError].filter(Boolean).join('\n');
  const loading = (isRelated ? related.loading : model.payload.loading) && !model.jobs.length;
  const jobHistoryLoading = model.tab === 'jobs' && model.jobHistory.isLoading;
  return (
    <>
                  {(loading || jobHistoryLoading) && (
                    <p role="status" className="text-fg-muted text-sm">
                      {t('pipelines.loadingJobs')}
                    </p>
                  )}
                  {error && (
                    <p
                      role="alert"
                      className="whitespace-pre-line text-[var(--color-danger-fg)] text-sm"
                    >
                      {error}
                    </p>
                  )}
                  {!loading &&
                    !jobHistoryLoading &&
                    !error &&
                    !model.hasPipelineGraph &&
                    !filteredTotal && (
                      <p className="text-fg-muted text-sm">
                        {t('pipelines.thisPipelineHasNoJobs')}
                      </p>
                    )}
                  {(manager || gitlab) && filteredTotal > 0 && (
                    <div className="pipeline-manager-tools">
                      <input
                        className="glass-input min-w-0 rounded-md px-2.5 py-1.5 text-sm"
                        type="search"
                        aria-label={t('pipelines.filterJobs')}
                        placeholder={t('pipelines.filterJobs')}
                        value={model.jobSearch}
                        onChange={(event) =>
                          model.setJobSearch(event.target.value)
                        }
                      />
                      {model.tab !== 'failed' && (
                        <select
                          className="glass-control min-w-0 rounded-md px-2 py-1.5 text-sm"
                          aria-label={t('pipelines.status')}
                          value={model.jobStatus}
                          onChange={(event) =>
                            model.setJobStatus(event.target.value)
                          }
                        >
                          <option value="">{t('pipelines.allStatuses')}</option>
                          {model.jobStatuses.map((status) => (
                            <option key={status} value={status}>
                              {pipelineStatusLabel(status)}
                            </option>
                          ))}
                        </select>
                      )}
                      <span role="status" className="text-fg-muted text-xs">
                        {t('pipelines.jobResults', {
                          visible: model.visibleJobs.length,
                          total: filteredTotal,
                        })}
                      </span>
                    </div>
                  )}
                  {(filteredTotal > 0 || model.tab === 'failed') &&
                    model.visibleJobs.length === 0 && (
                      <p className="text-fg-muted text-sm">
                        {t('pipelines.noMatchingJobs')}
                      </p>
                    )}
                  {!showList &&
                    (model.visibleJobs.length > 0 ||
                      model.upstream ||
                      model.downstream.length > 0) && (
                      <PipelineStageGraph
                        key={model.runKey}
                        details={model}
                        detailsId={detailsId}
                      />
                    )}
                  {showList && model.visibleJobs.length > 0 && (
                    <ul className="pipeline-jobs-list">
                      {model.visibleJobs.map((job) => (
                        <PipelineJobItem
                          key={job.id}
                          model={model}
                          job={job}
                          detailsId={detailsId}
                          showMetadata
                        />
                      ))}
                    </ul>
                  )}
                  {!isRelated && moreJobs}
                  <div id={detailsId} hidden={!selectedJob}>
                    {selectedJob && (
                      <div key={selectedJob.id} ref={model.revealJobDetails}>
                        <PipelineJobDetails
                          projectId={projectId}
                          job={selectedJob}
                          logSource={jobLogSource}
                        />
                      </div>
                    )}
                  </div>
    </>
  );
});
