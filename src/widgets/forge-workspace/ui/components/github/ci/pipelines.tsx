import type { GithubWorkflowRun } from '@/shared/api/github/workspace/ci/api';
import { t } from '@/shared/lib/i18n';
import { ArrowRotateRight, CircleStop } from '@/shared/lib/solid/icons';
import { commitSubject } from '@/widgets/pipeline-card/model/commits/commit';
import type { PipelineRunItem } from '@/widgets/pipeline-card/model/commits/history-run';
import { PipelineDetailsDialog } from '@/widgets/pipeline-card/ui/components/dialogs/pipeline-details-dialog';
import { PipelineCommitSha } from '@/widgets/pipeline-card/ui/components/overview/commit-sha';
import { PipelineHistory } from '@/widgets/pipeline-card/ui/components/overview/history';
import { PipelinesSection } from '@/widgets/pipeline-card/ui/components/overview/section';
import type { GithubChecks } from '../../../../model/github/ci/checks';
import {
  githubCiLink,
  githubPipelineJob,
  githubPipelineStatus,
} from '../../../../model/github/ci/pipeline-status';
import { ForgeLoadMore } from '../../load-more';
import { GithubExternalChecks } from './checks';
export const GithubPipelines = ({ model }: { model: GithubChecks }) => {
  return (
    <>
      {(() => {
        if (!model.scope) return null;
        const item = (run: GithubWorkflowRun): PipelineRunItem => ({
          key: String(run.id),
          id: run.id,
          name: run.name,
          status: githubPipelineStatus(run),
          href: githubCiLink(run.html_url),
          sha: run.head_sha ?? model.scope!.sha,
          commitFilesHref: model.commitFilesHref(run),
          commitMessage: run.head_commit?.message,
          open: () => model.select(run),
        });
        const action =
          model.selectedRun?.status === 'completed' ? 'rerun' : 'cancel';
        const label = t(action === 'rerun' ? 'common.retry' : 'common.cancel2');
        const ActionIcon = action === 'rerun' ? ArrowRotateRight : CircleStop;
        const canManage =
          model.review.pullActions.permissions.data?.permissions?.push;
        const sha = model.selectedRun?.head_sha ?? model.scope.sha;
        const message = model.selectedRun?.head_commit?.message;
        return (
          <PipelinesSection
            provider="github"
            cards={model.history.slice(0, 3).map(item)}
            loading={model.runs.isLoading}
            empty={!model.history.length}
            error={Boolean(model.runs.error)}
          >
            <GithubExternalChecks model={model} />
            {model.selectedRun && (
              <PipelineDetailsDialog
                pipelineId={model.selectedRun.id}
                pipeline={{
                  status: githubPipelineStatus(model.selectedRun),
                  ref: model.selectedRun.head_branch,
                  web_url: githubCiLink(model.selectedRun.html_url),
                }}
                kindLabel={model.selectedRun.name}
                description={
                  <dl class="pipeline-manager-meta">
                    {model.selectedRun.head_branch && (
                      <div>
                        <dt>{t('pipelines.branchOrTag')}</dt>
                        <dd class="font-mono">
                          {model.selectedRun.head_branch}
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt>{t('common.commit')}</dt>
                      <dd class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                        {message && (
                          <span title={message}>{commitSubject(message)}</span>
                        )}
                        <PipelineCommitSha
                          sha={sha}
                          href={model.commitFilesHref(model.selectedRun)}
                        />
                      </dd>
                    </div>
                  </dl>
                }
                jobLogSource={model.jobLogSource}
                manager={{
                  heading: t('pipelines.prPipelineManager', {
                    id: model.scope.resource.number,
                  }),
                  history: (
                    <PipelineHistory
                      items={model.history.map(item)}
                      selection={String(model.selectedRun.id)}
                      loading={model.runs.isLoading}
                      error={Boolean(model.runs.error)}
                      hasMore={model.runs.hasNextPage}
                      refreshing={model.runs.isFetching}
                      onLoadMore={() => void model.runs.fetchNextPage()}
                    />
                  ),
                }}
                actions={
                  canManage && (
                    <button
                      class="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
                      type="button"
                      aria-label={t(
                        action === 'rerun'
                          ? 'forge.rerunWorkflow'
                          : 'forge.cancelWorkflow',
                      )}
                      disabled={model.busy}
                      onClick={() => void model.act(action)}
                    >
                      <ActionIcon className="size-4" aria-hidden="true" />
                      {model.busy ? t('pipelines.working') : label}
                    </button>
                  )
                }
                onRefresh={model.refresh}
                refreshing={model.runs.isFetching || model.jobs.isFetching}
                jobs={
                  model.jobs.data?.pages.flatMap(({ items }) =>
                    items.map((job) =>
                      githubPipelineJob(job, model.selectedRun!.name),
                    ),
                  ) ?? []
                }
                moreJobs={<ForgeLoadMore query={model.jobs} />}
                loading={model.jobs.isLoading}
                error={[model.jobs.error?.message, model.error]
                  .filter(Boolean)
                  .join('\n')}
                onClose={model.reset}
              />
            )}
          </PipelinesSection>
        );
      })()}
    </>
  );
};
