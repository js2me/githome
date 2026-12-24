import { withViewModel } from 'mobx-view-model-solid';
import { GitLabReviewRows } from '@/entities/gitlab-merge-requests';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { CodePullRequest, Timeline } from '@/shared/lib/solid/icons';
import { RecentActivityVM } from '../../../model/recent-activity';
import { ActivityCard } from './activity-card';

const rowClass =
  'flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-2.5 text-left text-sm hover:bg-[var(--glass-hover)]';
export const RecentActivity = withViewModel(RecentActivityVM, ({ model }) => {
  const mergeRequests = derived(() => model.mergeRequestRows);
  const pipelines = derived(() => model.pipelines.data ?? []);
  const mergeRequestError = derived(
    () => !mergeRequests.value.length && model.mergeRequests.isError,
  );
  const pipelineError = derived(
    () => !pipelines.value.length && model.pipelines.isError,
  );
  return (
    <aside class="grid min-w-0 gap-4">
      <ActivityCard
        title={t('repository.openMergeRequests')}
        icon={CodePullRequest}
        onMore={model.openMergeRequests}
        isError={mergeRequestError.value}
        listClassName="[container-type:inline-size]"
        status={
          mergeRequests.value.length
            ? undefined
            : t(
                model.mergeRequests.isPending
                  ? 'home.loadingMergeRequests'
                  : mergeRequestError.value
                    ? 'review.couldNotLoadMergeRequests'
                    : 'review.noOpenMergeRequestsYet',
              )
        }
      >
        <GitLabReviewRows
          rows={mergeRequests.value}
          onSelect={model.openMergeRequest}
        />
      </ActivityCard>
      <ActivityCard
        title={t('repository.latestPipelines')}
        icon={Timeline}
        onMore={model.openPipelines}
        isError={pipelineError.value}
        status={
          pipelines.value.length
            ? undefined
            : t(
                model.pipelines.isPending
                  ? 'pipelines.loadingPipelines'
                  : pipelineError.value
                    ? 'pipelines.couldNotLoadPipelines'
                    : 'pipelines.thisProjectHasNoPipelinesYet',
              )
        }
      >
        {pipelines.value.map((pipeline) => (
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
