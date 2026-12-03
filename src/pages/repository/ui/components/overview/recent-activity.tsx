import { CodePullRequest, Timeline } from '@gravity-ui/icons';
import { withViewModel } from 'mobx-view-model-react';
import { GitLabReviewRows } from '@/entities/gitlab-merge-requests';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { RecentActivityVM } from '../../../model/recent-activity';
import { ActivityCard } from './activity-card';

const rowClass =
  'flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-2.5 text-left text-sm hover:bg-[var(--glass-hover)]';

export const RecentActivity = withViewModel(RecentActivityVM, ({ model }) => {
  const mergeRequests = model.mergeRequestRows;
  const pipelines = model.pipelines.data ?? [];
  const mergeRequestError =
    !mergeRequests.length && model.mergeRequests.isError;
  const pipelineError = !pipelines.length && model.pipelines.isError;

  return (
    <aside className="grid min-w-0 gap-4">
      <ActivityCard
        title={t('repository.openMergeRequests')}
        icon={CodePullRequest}
        onMore={model.openMergeRequests}
        isError={mergeRequestError}
        listClassName="[container-type:inline-size]"
        status={
          mergeRequests.length
            ? undefined
            : t(
                model.mergeRequests.isPending
                  ? 'home.loadingMergeRequests'
                  : mergeRequestError
                    ? 'review.couldNotLoadMergeRequests'
                    : 'review.noOpenMergeRequestsYet',
              )
        }
      >
        <GitLabReviewRows
          rows={mergeRequests}
          onSelect={model.openMergeRequest}
        />
      </ActivityCard>
      <ActivityCard
        title={t('repository.latestPipelines')}
        icon={Timeline}
        onMore={model.openPipelines}
        isError={pipelineError}
        status={
          pipelines.length
            ? undefined
            : t(
                model.pipelines.isPending
                  ? 'pipelines.loadingPipelines'
                  : pipelineError
                    ? 'pipelines.couldNotLoadPipelines'
                    : 'pipelines.thisProjectHasNoPipelinesYet',
              )
        }
      >
        {pipelines.map((pipeline) => (
          <li key={pipeline.id}>
            <button
              type="button"
              className={rowClass}
              onClick={() => model.openPipeline(pipeline.id)}
            >
              <PipelineStatus status={pipeline.status} iconOnly compact />
              <span className="shrink-0 font-mono text-fg-muted text-xs">
                #{pipeline.id}
              </span>
              <span className="min-w-0 truncate" title={pipeline.ref}>
                {pipeline.ref}
              </span>
            </button>
          </li>
        ))}
      </ActivityCard>
    </aside>
  );
});
