import { observer } from 'mobx-react-lite';
import { durationLabel } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { PipelineDetailsDialog } from '@/widgets/pipeline-card';
import { getPipelineMergeRequestIid } from '../../model/pipeline-list';
import { DateTime } from './date-time';
import { RunAction } from './run-action';
import {
  control,
  errorText,
  pipelineSourceLabel,
  type RunProps,
} from './run-presentation';

export const RunDetails = observer(({ model, run }: RunProps) => {
  const list = model.pipelineList;
  const iid = getPipelineMergeRequestIid(run);
  const mr = list.mergeRequestForPipeline(run);
  const duration = durationLabel(run.duration);
  const user = list.userForPipeline(run);
  const author = user?.name || user?.username;
  return (
    <PipelineDetailsDialog
      projectId={run.project_id}
      projectPath={model.projectPath}
      onRefresh={model.refreshDetails}
      refreshing={model.jobs.isFetching}
      pipelineId={run.id}
      pipeline={run}
      jobs={model.jobs.data ?? []}
      loading={model.jobs.isLoading}
      onClose={model.closeDetails}
      error={
        model.jobs.error
          ? errorText(model.jobs.error, t('pipelines.couldNotLoadJobs'))
          : null
      }
      description={
        <>
          {mr && (
            <p className="mb-2 font-semibold text-fg-default">{mr.title}</p>
          )}
          <dl className="pipeline-details-meta">
            <div>
              <dt>{t('pipelines.branchOrTag')}</dt>
              <dd className="font-mono">{mr?.source_branch || run.ref}</dd>
            </div>
            {run.sha && (
              <div>
                <dt>{t('common.commit')}</dt>
                <dd>
                  <CommitFilesLink
                    sha={run.sha}
                    href={model.commitFilesHref(run)}
                  />
                </dd>
              </div>
            )}
            {run.source && (
              <div>
                <dt>{t('pipelines.source')}</dt>
                <dd>{pipelineSourceLabel(run.source)}</dd>
              </div>
            )}
            {author && (
              <div>
                <dt>{t('pipelines.author')}</dt>
                <dd>{author}</dd>
              </div>
            )}
            <div>
              <dt>{t('common.updated')}</dt>
              <dd>
                <DateTime value={run.updated_at || run.created_at} />
              </dd>
            </div>
            {duration && (
              <div>
                <dt>{t('pipelines.duration')}</dt>
                <dd>{duration}</dd>
              </div>
            )}
          </dl>
          {(list.actionError || model.jobActionError) && (
            <p
              role="alert"
              className="mt-3 whitespace-pre-line text-[var(--color-danger-fg)] text-sm"
            >
              {[list.actionError, model.jobActionError]
                .filter(Boolean)
                .join('\n')}
            </p>
          )}
        </>
      }
      actions={
        <>
          {iid !== null && (
            <button
              className={control}
              type="button"
              onClick={() => list.openMergeRequest(iid)}
            >
              {t('pipelines.openMergeRequest', { id: iid })}
            </button>
          )}
          <RunAction model={model} run={run} />
        </>
      }
      jobControls={{
        allowStatusFallback: list.canManageJobs,
        blocked: list.busyPipelineId === run.id,
        pendingAction: model.pendingJobAction,
        run: model.runJobs,
      }}
    />
  );
});
