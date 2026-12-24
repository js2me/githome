import { withPropsViewModel } from 'mobx-view-model-solid';
import { Dynamic } from 'solid-js/web';
import { durationLabel } from '@/entities/gitlab-pipelines';
import { getLocale, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ArrowRotateRight, CircleStop } from '@/shared/lib/solid/icons';
import { commitSubject } from '../../../model/commits/commit';
import { PipelineRunVM } from '../../../model/vm';
import { PipelineCommitSha } from '../overview/commit-sha';
import { PipelineDetailsDialog } from './pipeline-details-dialog';
export const PipelineRunDialog = withPropsViewModel(
  PipelineRunVM,
  ({ model }) => {
    const run = derived(() => model.pipelineQuery.data);
    const ref = derived(() => model.pipeline?.ref);
    const sha = derived(() => model.pipeline?.sha);
    const commit = derived(() => model.commitQuery.data);
    const message = derived(() => commit.value?.message || commit.value?.title);
    const subject = derived(() => commitSubject(message.value));
    const date = derived(() => run.value?.updated_at || run.value?.created_at);
    const duration = derived(() => durationLabel(run.value?.duration));
    const cancel = derived(() => model.pipelineAction === 'cancel');
    const actionLabel = derived(() =>
      cancel.value ? t('common.cancel2') : t('common.retry'),
    );
    const getActionIcon = () => (cancel.value ? CircleStop : ArrowRotateRight);
    return (
      <PipelineDetailsDialog
        projectId={model.payload.projectId}
        projectPath={model.projectPath}
        pipelineId={model.payload.pipelineId}
        pipeline={model.pipeline}
        kindLabel={model.payload.labelKey && t(model.payload.labelKey)}
        manager={
          model.payload.heading
            ? {
                history: model.payload.history,
                heading: model.payload.heading,
              }
            : undefined
        }
        description={
          (ref.value || sha.value || date.value || duration.value) && (
            <dl class="pipeline-manager-meta">
              {ref.value && (
                <div>
                  <dt>{t('pipelines.branchOrTag')}</dt>
                  <dd class="font-mono">{ref.value}</dd>
                </div>
              )}
              {sha.value && (
                <div>
                  <dt>{t('common.commit')}</dt>
                  <dd class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    {subject.value && (
                      <span title={message.value}>{subject.value}</span>
                    )}
                    <PipelineCommitSha
                      sha={sha.value}
                      href={model.commitFilesHref}
                    />
                  </dd>
                </div>
              )}
              {date.value && (
                <div>
                  <dt>{t('common.updated')}</dt>
                  <dd>
                    <time dateTime={date.value}>
                      {new Date(date.value).toLocaleString(getLocale(), {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </time>
                  </dd>
                </div>
              )}
              {duration.value && (
                <div>
                  <dt>{t('pipelines.duration')}</dt>
                  <dd>{duration.value}</dd>
                </div>
              )}
            </dl>
          )
        }
        onRefresh={model.refreshDetails}
        actions={
          model.pipelineAction && (
            <button
              class="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
              type="button"
              aria-label={t('pipelines.pipeline', {
                v1: actionLabel.value,
                v2: model.payload.pipelineId,
              })}
              disabled={
                Boolean(model.busyPipeline) || model.jobRunner.hasPending
              }
              onClick={() => void model.runPipelineAction()}
            >
              <Dynamic
                component={getActionIcon()}
                className="size-4"
                aria-hidden="true"
              />
              {model.busyPipeline ? t('pipelines.working') : actionLabel.value}
            </button>
          )
        }
        refreshing={
          model.payload.historyRefreshing ||
          model.jobsQuery.isFetching ||
          model.pipelineQuery.isFetching
        }
        jobs={model.jobs}
        loading={model.isLoading}
        error={[
          model.pipelineErrorMessage,
          model.errorMessage,
          model.actionError,
        ]
          .filter(Boolean)
          .join('\n')}
        onClose={model.payload.onClose}
        jobControls={{
          allowStatusFallback: model.canRunJobs,
          blocked: Boolean(model.busyPipeline),
          pendingAction: model.pendingJobAction,
          run: model.runJobs,
        }}
      />
    );
  },
);
