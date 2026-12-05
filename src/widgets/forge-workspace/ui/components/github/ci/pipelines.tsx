import { ArrowRotateRight, CircleStop } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { GithubWorkflowRun } from '@/shared/api/github/workspace/ci/api';
import { t } from '@/shared/lib/i18n';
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

export const GithubPipelines = observer(
  ({ model }: { model: GithubChecks }) => {
    const { scope, runs, jobs, history, selectedRun, jobLogSource } = model;
    if (!scope) return null;
    const item = (run: GithubWorkflowRun): PipelineRunItem => ({
      key: String(run.id),
      id: run.id,
      name: run.name,
      status: githubPipelineStatus(run),
      href: githubCiLink(run.html_url),
      sha: run.head_sha ?? scope.sha,
      commitFilesHref: model.commitFilesHref(run),
      commitMessage: run.head_commit?.message,
      open: () => model.select(run),
    });
    const action = selectedRun?.status === 'completed' ? 'rerun' : 'cancel';
    const label = t(action === 'rerun' ? 'common.retry' : 'common.cancel2');
    const ActionIcon = action === 'rerun' ? ArrowRotateRight : CircleStop;
    const canManage =
      model.review.pullActions.permissions.data?.permissions?.push;
    const sha = selectedRun?.head_sha ?? scope.sha;
    const message = selectedRun?.head_commit?.message;
    return (
      <PipelinesSection
        provider="github"
        cards={history.slice(0, 3).map(item)}
        loading={runs.isLoading}
        empty={!history.length}
        error={Boolean(runs.error)}
      >
        <GithubExternalChecks model={model} />
        {selectedRun && (
          <PipelineDetailsDialog
            pipelineId={selectedRun.id}
            pipeline={{
              status: githubPipelineStatus(selectedRun),
              ref: selectedRun.head_branch,
              web_url: githubCiLink(selectedRun.html_url),
            }}
            kindLabel={selectedRun.name}
            description={
              <dl className="pipeline-manager-meta">
                {selectedRun.head_branch && (
                  <div>
                    <dt>{t('pipelines.branchOrTag')}</dt>
                    <dd className="font-mono">{selectedRun.head_branch}</dd>
                  </div>
                )}
                <div>
                  <dt>{t('common.commit')}</dt>
                  <dd className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    {message && (
                      <span title={message}>{commitSubject(message)}</span>
                    )}
                    <PipelineCommitSha
                      sha={sha}
                      href={model.commitFilesHref(selectedRun)}
                    />
                  </dd>
                </div>
              </dl>
            }
            jobLogSource={jobLogSource}
            manager={{
              heading: t('pipelines.prPipelineManager', {
                id: scope.resource.number,
              }),
              history: (
                <PipelineHistory
                  items={history.map(item)}
                  selection={String(selectedRun.id)}
                  loading={runs.isLoading}
                  error={Boolean(runs.error)}
                  hasMore={runs.hasNextPage}
                  refreshing={runs.isFetching}
                  onLoadMore={() => void runs.fetchNextPage()}
                />
              ),
            }}
            actions={
              canManage && (
                <button
                  className="glass-control inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold text-sm"
                  type="button"
                  aria-label={t(
                    action === 'rerun'
                      ? 'forge.rerunWorkflow'
                      : 'forge.cancelWorkflow',
                  )}
                  disabled={model.busy}
                  onClick={() => void model.act(action)}
                >
                  <ActionIcon className="size-4" aria-hidden />
                  {model.busy ? t('pipelines.working') : label}
                </button>
              )
            }
            onRefresh={model.refresh}
            refreshing={runs.isFetching || jobs.isFetching}
            jobs={
              jobs.data?.pages.flatMap(({ items }) =>
                items.map((job) => githubPipelineJob(job, selectedRun.name)),
              ) ?? []
            }
            moreJobs={<ForgeLoadMore query={jobs} />}
            loading={jobs.isLoading}
            error={[jobs.error?.message, model.error]
              .filter(Boolean)
              .join('\n')}
            onClose={model.reset}
          />
        )}
      </PipelinesSection>
    );
  },
);
