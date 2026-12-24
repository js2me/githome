import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { durationLabel } from '@/entities/gitlab-pipelines';
import { getLocale, t } from '@/shared/lib/i18n';
import { ArrowRotateRight, CircleStop } from '@/shared/lib/solid/icons';
import { commitSubject } from '../../../model/commits/commit';
import { PipelineRunVM } from '../../../model/vm';
import { PipelineCommitSha } from '../overview/commit-sha';
import { PipelineDetailsDialog } from './pipeline-details-dialog';
export const PipelineRunDialog = withPropsViewModel(
  PipelineRunVM,
  ({ model }) => {
    const message = () =>
      model.commitQuery.data?.message || model.commitQuery.data?.title;
    const subject = createMemo(() => commitSubject(message()));
    const date = () =>
      model.pipelineQuery.data?.updated_at ||
      model.pipelineQuery.data?.created_at;
    const duration = createMemo(() =>
      durationLabel(model.pipelineQuery.data?.duration),
    );
    const cancel = () => model.pipelineAction === 'cancel';
    const actionLabel = createMemo(() =>
      cancel() ? t('common.cancel2') : t('common.retry'),
    );
    const getActionIcon = () => (cancel() ? CircleStop : ArrowRotateRight);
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
          (model.pipeline?.ref ||
            model.pipeline?.sha ||
            date() ||
            duration()) && (
            <dl class="pipeline-manager-meta">
              {model.pipeline?.ref && (
                <div>
                  <dt>{t('pipelines.branchOrTag')}</dt>
                  <dd class="font-mono">{model.pipeline?.ref}</dd>
                </div>
              )}
              {model.pipeline?.sha && (
                <div>
                  <dt>{t('common.commit')}</dt>
                  <dd class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    {subject() && <span title={message()}>{subject()}</span>}
                    <PipelineCommitSha
                      sha={model.pipeline?.sha}
                      href={model.commitFilesHref}
                    />
                  </dd>
                </div>
              )}
              <Show when={date()}>
                {(updatedAt) => (
                  <div>
                    <dt>{t('common.updated')}</dt>
                    <dd>
                      <time dateTime={updatedAt()}>
                        {new Date(updatedAt()).toLocaleString(getLocale(), {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </time>
                    </dd>
                  </div>
                )}
              </Show>
              {duration() && (
                <div>
                  <dt>{t('pipelines.duration')}</dt>
                  <dd>{duration()}</dd>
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
                v1: actionLabel(),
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
              {model.busyPipeline ? t('pipelines.working') : actionLabel()}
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
