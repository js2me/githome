import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createSignal, Show } from 'solid-js';
import { durationLabel } from '@/entities/gitlab-pipelines/model/duration-label';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { PipelineDetailsDialog } from '@/widgets/pipeline-card/ui/components/dialogs/pipeline-details-dialog';
import { getPipelineMergeRequestIid } from '../../model/pipeline-list';
import { PipelinesPageVM } from '../../model/vm';
import { DateTime } from './date-time';
import { MergeRequestLink } from './links/merge-request-link';
import { RunAction } from './run-action';
import {
  errorText,
  pipelineSourceLabel,
  type RunProps,
} from './run-presentation';
export const RunDetails = (props: RunProps) => {
  const model = useViewModel(PipelinesPageVM);

  const list = model.pipelineList;

  const iid = createMemo(() => getPipelineMergeRequestIid(props.run));
  const mr = createMemo(() => list.mergeRequestForPipeline(props.run));
  const user = createMemo(() => list.userForPipeline(props.run));
  const description = (
    <>
      <Show when={mr()}>
        {(request) => (
          <p class="mb-2 font-semibold text-fg-default">{request().title}</p>
        )}
      </Show>
      <dl class="pipeline-details-meta">
        <div>
          <dt>{t('pipelines.branchOrTag')}</dt>
          <dd class="font-mono">{mr()?.source_branch || props.run.ref}</dd>
        </div>
        {props.run.sha && (
          <div>
            <dt>{t('common.commit')}</dt>
            <dd>
              <CommitFilesLink
                sha={props.run.sha}
                href={model.commitFilesHref(props.run)}
              />
            </dd>
          </div>
        )}
        {(props.run.source || iid() !== null) && (
          <div>
            <dt>{t('pipelines.source')}</dt>
            <dd class="flex flex-wrap items-baseline gap-x-2">
              {props.run.source &&
                (props.run.source !== 'merge_request_event' ||
                  iid() === null) && (
                  <span>{pipelineSourceLabel(props.run.source)}</span>
                )}
              <Show when={iid()}>
                {(requestId) => (
                  <MergeRequestLink
                    iid={requestId()}
                    className="cursor-pointer text-fg-link underline underline-offset-2"
                    onOpen={(id) => {
                      model.closeDetails();
                      list.openMergeRequest(id);
                    }}
                  />
                )}
              </Show>
            </dd>
          </div>
        )}
        <Show when={user()?.name || user()?.username}>
          {(name) => (
            <div>
              <dt>{t('pipelines.author')}</dt>
              <dd>
                <GitlabUserPopover
                  className="[&:is(button)]:text-fg-link"
                  user={user()}
                >
                  {name()}
                </GitlabUserPopover>
              </dd>
            </div>
          )}
        </Show>
        <div>
          <dt>{t('common.updated')}</dt>
          <dd>
            <DateTime value={props.run.updated_at || props.run.created_at} />
          </dd>
        </div>
        <Show when={durationLabel(props.run.duration)}>
          {(duration) => (
            <div>
              <dt>{t('pipelines.duration')}</dt>
              <dd>{duration()}</dd>
            </div>
          )}
        </Show>
      </dl>
      {(list.actionError || model.jobActionError) && (
        <p
          role="alert"
          class="mt-3 whitespace-pre-line text-[var(--color-danger-fg)] text-sm"
        >
          {[list.actionError, model.jobActionError].filter(Boolean).join('\n')}
        </p>
      )}
    </>
  );
  const [confirming, setConfirming] = createSignal(false);
  const actions = (
    <>
      <RunAction run={props.run} />
      {list.canDeleteRun(props.run) && (
        <div class="flex flex-wrap items-center gap-2 text-xs">
          {confirming() && (
            <>
              <span>
                {t('pipelines.confirmDeleteRun', { id: props.run.id })}
              </span>
              <button
                class="glass-control rounded-md px-2 py-1"
                type="button"
                onClick={() => setConfirming(false)}
              >
                {t('common.cancel')}
              </button>
            </>
          )}
          <button
            class="glass-control rounded-md px-2 py-1 text-[var(--color-danger-fg)]"
            type="button"
            disabled={list.busyPipelineId !== null || list.jobRunner.hasPending}
            onClick={() => {
              if (confirming()) void model.deletePipeline(props.run);
              setConfirming(!confirming());
            }}
          >
            {t(confirming() ? 'sync.confirm' : 'pipelines.deleteRun')}
          </button>
        </div>
      )}
    </>
  );

  return (
    <PipelineDetailsDialog
      projectId={props.run.project_id}
      projectPath={model.projectPath}
      onRefresh={model.refreshDetails}
      refreshing={model.jobs.isFetching}
      pipelineId={props.run.id}
      linkedJobId={model.linkedJobId}
      onLinkedJobClose={model.clearLinkedJob}
      pipeline={props.run}
      jobs={model.jobs.data ?? []}
      loading={model.jobs.isLoading}
      onClose={model.closeDetails}
      error={
        model.jobs.error
          ? errorText(model.jobs.error, t('pipelines.couldNotLoadJobs'))
          : null
      }
      description={description}
      actions={actions}
      jobControls={{
        allowStatusFallback: list.canManageJobs,
        blocked: list.busyPipelineId === props.run.id,
        pendingAction: model.pendingJobAction,
        run: model.runJobs,
      }}
    />
  );
};
