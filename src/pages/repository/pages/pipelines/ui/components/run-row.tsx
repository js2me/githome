import {
  ChevronRight,
  CodeCommit,
  CodeFork,
  CodePullRequest,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { durationLabel } from '@/entities/gitlab-pipelines/model/duration-label';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { PipelineStageChain } from '@/widgets/pipeline-stage-chain/ui';
import { getPipelineMergeRequestIid } from '../../model/pipeline-list';
import { DateTime } from './date-time';
import { MergeRequestLink } from './links/merge-request-link';
import { RunAction } from './run-action';
import type { RunProps } from './run-presentation';

export const RunRow = observer(({ model, run }: RunProps) => {
  const list = model.pipelineList;
  const iid = getPipelineMergeRequestIid(run);
  const mr = list.mergeRequestForPipeline(run);
  const title =
    mr?.title ||
    (iid !== null ? t('pipelines.pipelineNumber', { id: run.id }) : run.ref);
  const titleId = `pipeline-title-${run.id}`;
  const statusId = `pipeline-status-${run.id}`;
  const summary = list.pipelineJobSummariesQuery.data?.[run.id];
  const duration = durationLabel(run.duration);
  const user = list.userForPipeline(run);
  const author = user?.name || user?.username;
  const RefIcon = iid === null ? CodeFork : CodePullRequest;
  return (
    <li className="pipeline-run">
      <div className="pipeline-identity">
        <span className="pipeline-ref-icon" aria-hidden>
          <RefIcon width={18} height={18} />
        </span>
        <div className="min-w-0">
          <button
            className="pipeline-open"
            type="button"
            aria-haspopup="dialog"
            aria-label={t('pipelines.openPipeline', { v1: run.id })}
            aria-describedby={`${titleId} ${statusId}`}
            onClick={() => model.openDetails(run)}
          >
            <span id={titleId}>{title}</span>
          </button>
          <div className="pipeline-meta">
            <span className="font-mono">#{run.id}</span>
            {run.sha && (
              <CommitFilesLink
                className="relative inline-flex items-center gap-1"
                href={model.commitFilesHref(run)}
                sha={run.sha}
              >
                <CodeCommit width={13} height={13} aria-hidden />
              </CommitFilesLink>
            )}
            {mr?.source_branch && (
              <span className="truncate font-mono" title={mr.source_branch}>
                {mr.source_branch}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="pipeline-author">
        {author && (
          <>
            <span className="sr-only">{t('pipelines.author')} </span>
            <span aria-hidden>
              <GitlabAvatar
                avatarUrl={user?.avatar_url}
                name={author}
                className="size-5 rounded-full object-cover"
              />
            </span>
            <GitlabUserPopover
              className="truncate [&:is(button)]:relative [&:is(button)]:z-10 [&:is(button)]:text-fg-link"
              title={author}
              user={user}
            >
              {author}
            </GitlabUserPopover>
          </>
        )}
      </div>
      <div className="pipeline-status">
        {summary?.jobs.length || model.isLoadingJobSummary(run.id) ? (
          <button
            className="relative flex max-w-full cursor-pointer rounded-sm"
            type="button"
            aria-haspopup="dialog"
            aria-label={t('pipelines.openPipeline', { v1: run.id })}
            aria-describedby={statusId}
            onClick={() => model.openDetails(run)}
          >
            <PipelineStageChain
              summary={summary}
              status={run.status}
              statusId={statusId}
            />
          </button>
        ) : (
          <span id={statusId}>
            <PipelineStatus status={run.status} />
          </span>
        )}
      </div>
      <div className="pipeline-activity">
        <DateTime value={run.updated_at || run.created_at} />
        {duration && <span className="text-fg-muted text-xs">{duration}</span>}
      </div>
      <div className="pipeline-row-actions">
        {iid !== null && (
          <MergeRequestLink
            className="pipeline-mr-link"
            iid={iid}
            onOpen={list.openMergeRequest}
          />
        )}
        <RunAction model={model} run={run} compact />
        {run.web_url && (
          <CopyButton
            className="pipeline-icon-action"
            value={run.web_url}
            iconOnly
          />
        )}
      </div>
      <ChevronRight
        className="pipeline-chevron"
        width={15}
        height={15}
        aria-hidden
      />
    </li>
  );
});
