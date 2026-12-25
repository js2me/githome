import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { durationLabel } from '@/entities/gitlab-pipelines/model/duration-label';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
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
import { PipelinesPageVM } from '../../model/vm';
import { DateTime } from './date-time';
import { MergeRequestLink } from './links/merge-request-link';
import { RunAction } from './run-action';
import type { RunProps } from './run-presentation';
export const RunRow = (props: RunProps) => {
  const model = useViewModel(PipelinesPageVM);

  const list = model.pipelineList;

  const iid = createMemo(() => getPipelineMergeRequestIid(props.run));
  const mr = createMemo(() => list.mergeRequestForPipeline(props.run));

  const titleId = `pipeline-title-${props.run.id}`;
  const statusId = `pipeline-status-${props.run.id}`;
  const summary = () => list.pipelineJobSummariesQuery.data?.[props.run.id];

  const user = createMemo(() => list.userForPipeline(props.run));

  return (
    <li class="pipeline-run">
      <div class="pipeline-identity">
        <span class="pipeline-ref-icon" aria-hidden="true">
          <Dynamic
            component={iid() === null ? CodeFork : CodePullRequest}
            width={18}
            height={18}
          />
        </span>
        <div class="min-w-0">
          <button
            class="pipeline-open"
            type="button"
            aria-haspopup="dialog"
            aria-label={t('pipelines.openPipeline', {
              v1: props.run.id,
            })}
            aria-describedby={`${titleId} ${statusId}`}
            onClick={() => model.openDetails(props.run)}
          >
            <span id={titleId}>
              {mr()?.title ||
                (iid() !== null
                  ? t('pipelines.pipelineNumber', {
                      id: props.run.id,
                    })
                  : props.run.ref)}
            </span>
          </button>
          <div class="pipeline-meta">
            <span class="font-mono">#{props.run.id}</span>
            {props.run.sha && (
              <CommitFilesLink
                className="relative inline-flex items-center gap-1"
                href={model.commitFilesHref(props.run)}
                sha={props.run.sha}
              >
                <CodeCommit width={13} height={13} aria-hidden="true" />
              </CommitFilesLink>
            )}
            {mr()?.source_branch && (
              <span class="truncate font-mono" title={mr()?.source_branch}>
                {mr()?.source_branch}
              </span>
            )}
          </div>
        </div>
      </div>
      <div class="pipeline-author">
        <Show when={user()?.name || user()?.username}>
          {(name) => (
            <>
              <span class="sr-only">{t('pipelines.author')} </span>
              <span aria-hidden="true">
                <GitlabAvatar
                  avatarUrl={user()?.avatar_url}
                  name={name()}
                  className="size-5 rounded-full object-cover"
                />
              </span>
              <GitlabUserPopover
                className="truncate [&:is(button)]:relative [&:is(button)]:z-10 [&:is(button)]:text-fg-link"
                title={name()}
                user={user()}
              >
                {name()}
              </GitlabUserPopover>
            </>
          )}
        </Show>
      </div>
      <div class="pipeline-status">
        {summary()?.jobs.length || model.isLoadingJobSummary(props.run.id) ? (
          <button
            class="relative flex max-w-full cursor-pointer rounded-sm"
            type="button"
            aria-haspopup="dialog"
            aria-label={t('pipelines.openPipeline', {
              v1: props.run.id,
            })}
            aria-describedby={statusId}
            onClick={() => model.openDetails(props.run)}
          >
            <PipelineStageChain
              summary={summary()}
              status={props.run.status}
              statusId={statusId}
            />
          </button>
        ) : (
          <span id={statusId}>
            <PipelineStatus status={props.run.status} />
          </span>
        )}
      </div>
      <div class="pipeline-activity">
        <DateTime value={props.run.updated_at || props.run.created_at} />
        <Show when={durationLabel(props.run.duration)}>
          {(duration) => (
            <span class="text-fg-muted text-xs">{duration()}</span>
          )}
        </Show>
      </div>
      <div class="pipeline-row-actions">
        <Show when={iid()}>
          {(requestId) => (
            <MergeRequestLink
              className="pipeline-mr-link"
              iid={requestId()}
              onOpen={list.openMergeRequest}
            />
          )}
        </Show>
        <RunAction run={props.run} compact />
        {props.run.web_url && (
          <CopyButton
            className="pipeline-icon-action"
            value={props.run.web_url}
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
