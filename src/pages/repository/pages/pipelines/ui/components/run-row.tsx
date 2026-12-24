import { durationLabel } from '@/entities/gitlab-pipelines/model/duration-label';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import {
  ChevronRight,
  CodeCommit,
  CodeFork,
  CodePullRequest,
} from '@/shared/lib/solid/icons';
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
export const RunRow = (_props: RunProps) => {
  const model = _props.model;
  const list = derived(() => model.pipelineList);
  const iid = derived(() => getPipelineMergeRequestIid(_props.run));
  const mr = derived(() => list.value.mergeRequestForPipeline(_props.run));
  const title = derived(
    () =>
      mr.value?.title ||
      (iid.value !== null
        ? t('pipelines.pipelineNumber', {
            id: _props.run.id,
          })
        : _props.run.ref),
  );
  const titleId = `pipeline-title-${_props.run.id}`;
  const statusId = `pipeline-status-${_props.run.id}`;
  const summary = derived(
    () => list.value.pipelineJobSummariesQuery.data?.[_props.run.id],
  );
  const duration = derived(() => durationLabel(_props.run.duration));
  const user = derived(() => list.value.userForPipeline(_props.run));
  const author = derived(() => user.value?.name || user.value?.username);
  const RefIcon = iid.value === null ? CodeFork : CodePullRequest;
  return (
    <li class="pipeline-run">
      <div class="pipeline-identity">
        <span class="pipeline-ref-icon" aria-hidden="true">
          <RefIcon width={18} height={18} />
        </span>
        <div class="min-w-0">
          <button
            class="pipeline-open"
            type="button"
            aria-haspopup="dialog"
            aria-label={t('pipelines.openPipeline', {
              v1: _props.run.id,
            })}
            aria-describedby={`${titleId} ${statusId}`}
            onClick={() => model.openDetails(_props.run)}
          >
            <span id={titleId}>{title.value}</span>
          </button>
          <div class="pipeline-meta">
            <span class="font-mono">#{_props.run.id}</span>
            {_props.run.sha && (
              <CommitFilesLink
                className="relative inline-flex items-center gap-1"
                href={model.commitFilesHref(_props.run)}
                sha={_props.run.sha}
              >
                <CodeCommit width={13} height={13} aria-hidden="true" />
              </CommitFilesLink>
            )}
            {mr.value?.source_branch && (
              <span class="truncate font-mono" title={mr.value.source_branch}>
                {mr.value.source_branch}
              </span>
            )}
          </div>
        </div>
      </div>
      <div class="pipeline-author">
        {author.value && (
          <>
            <span class="sr-only">{t('pipelines.author')} </span>
            <span aria-hidden="true">
              <GitlabAvatar
                avatarUrl={user.value?.avatar_url}
                name={author.value}
                className="size-5 rounded-full object-cover"
              />
            </span>
            <GitlabUserPopover
              className="truncate [&:is(button)]:relative [&:is(button)]:z-10 [&:is(button)]:text-fg-link"
              title={author.value}
              user={user.value}
            >
              {author.value}
            </GitlabUserPopover>
          </>
        )}
      </div>
      <div class="pipeline-status">
        {summary.value?.jobs.length ||
        model.isLoadingJobSummary(_props.run.id) ? (
          <button
            class="relative flex max-w-full cursor-pointer rounded-sm"
            type="button"
            aria-haspopup="dialog"
            aria-label={t('pipelines.openPipeline', {
              v1: _props.run.id,
            })}
            aria-describedby={statusId}
            onClick={() => model.openDetails(_props.run)}
          >
            <PipelineStageChain
              summary={summary.value}
              status={_props.run.status}
              statusId={statusId}
            />
          </button>
        ) : (
          <span id={statusId}>
            <PipelineStatus status={_props.run.status} />
          </span>
        )}
      </div>
      <div class="pipeline-activity">
        <DateTime value={_props.run.updated_at || _props.run.created_at} />
        {duration.value && (
          <span class="text-fg-muted text-xs">{duration.value}</span>
        )}
      </div>
      <div class="pipeline-row-actions">
        {iid.value !== null && (
          <MergeRequestLink
            className="pipeline-mr-link"
            iid={iid.value}
            onOpen={list.value.openMergeRequest}
          />
        )}
        <RunAction model={model} run={_props.run} compact />
        {_props.run.web_url && (
          <CopyButton
            className="pipeline-icon-action"
            value={_props.run.web_url}
            iconOnly
          />
        )}
      </div>
      <ChevronRight
        className="pipeline-chevron"
        width={15}
        height={15}
        aria-hidden="true"
      />
    </li>
  );
};
