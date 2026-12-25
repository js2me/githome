import { withViewModel } from 'mobx-view-model-solid';
import { GitLabReviewRows } from '@/entities/gitlab-merge-requests/ui';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { CodePullRequest, Timeline } from '@/shared/lib/solid/icons';
import { RecentActivityVM } from '../../../model/recent-activity';
import { ActivityCard } from './activity-card';

const rowClass =
  'flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-2.5 text-left text-sm hover:bg-[var(--glass-hover)]';
export const RecentActivity = withViewModel(RecentActivityVM, ({ model }) => {
  const pipelines = () => model.pipelines.data ?? [];
  const mergeRequestError = () =>
    !model.mergeRequestRows.length && model.mergeRequests.isError;
  const pipelineError = () => !pipelines().length && model.pipelines.isError;
  return (
    <aside class="grid min-w-0 gap-4">
      <ActivityCard
        title={t('repository.openMergeRequests')}
        icon={CodePullRequest}
        onMore={model.openMergeRequests}
        isError={mergeRequestError()}
        listClassName="[container-type:inline-size]"
        status={
          model.mergeRequestRows.length
            ? undefined
            : t(
                model.mergeRequests.isPending
                  ? 'home.loadingMergeRequests'
                  : mergeRequestError()
                    ? 'review.couldNotLoadMergeRequests'
                    : 'review.noOpenMergeRequestsYet',
              )
        }
      >
        <GitLabReviewRows
          rows={model.mergeRequestRows}
          onSelect={model.openMergeRequest}
        />
      </ActivityCard>
      <ActivityCard
        title={t('repository.latestPipelines')}
        icon={Timeline}
        onMore={model.openPipelines}
        isError={pipelineError()}
        status={
          pipelines().length
            ? undefined
            : t(
                model.pipelines.isPending
                  ? 'pipelines.loadingPipelines'
                  : pipelineError()
                    ? 'pipelines.couldNotLoadPipelines'
                    : 'pipelines.thisProjectHasNoPipelinesYet',
              )
        }
      >
        {pipelines().map((pipeline) => (
          <li>
            <button
              type="button"
              class={rowClass}
              onClick={() => model.openPipeline(pipeline.id)}
            >
              <PipelineStatus status={pipeline.status} iconOnly compact />
              <span class="shrink-0 font-mono text-fg-muted text-xs">
                #{pipeline.id}
              </span>
              <span class="min-w-0 truncate" title={pipeline.ref}>
                {pipeline.ref}
              </span>
            </button>
          </li>
        ))}
      </ActivityCard>
    </aside>
  );
});
