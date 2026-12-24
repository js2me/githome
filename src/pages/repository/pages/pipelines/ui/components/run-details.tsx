import { durationLabel } from '@/entities/gitlab-pipelines/model/duration-label';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { PipelineDetailsDialog } from '@/widgets/pipeline-card/ui/components/dialogs/pipeline-details-dialog';
import { getPipelineMergeRequestIid } from '../../model/pipeline-list';
import { DateTime } from './date-time';
import { MergeRequestLink } from './links/merge-request-link';
import { RunAction } from './run-action';
import {
  errorText,
  pipelineSourceLabel,
  type RunProps,
} from './run-presentation';
export const RunDetails = (_props: RunProps) => {
  const model = _props.model;
  const list = derived(() => model.pipelineList);
  const iid = derived(() => getPipelineMergeRequestIid(_props.run));
  const mr = derived(() => list.value.mergeRequestForPipeline(_props.run));
  const duration = derived(() => durationLabel(_props.run.duration));
  const user = derived(() => list.value.userForPipeline(_props.run));
  const author = derived(() => user.value?.name || user.value?.username);
  return (
    <PipelineDetailsDialog
      projectId={_props.run.project_id}
      projectPath={model.projectPath}
      onRefresh={model.refreshDetails}
      refreshing={model.jobs.isFetching}
      pipelineId={_props.run.id}
      linkedJobId={model.linkedJobId}
      onLinkedJobClose={model.clearLinkedJob}
      pipeline={_props.run}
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
          {mr.value && (
            <p class="mb-2 font-semibold text-fg-default">{mr.value.title}</p>
          )}
          <dl class="pipeline-details-meta">
            <div>
              <dt>{t('pipelines.branchOrTag')}</dt>
              <dd class="font-mono">
                {mr.value?.source_branch || _props.run.ref}
              </dd>
            </div>
            {_props.run.sha && (
              <div>
                <dt>{t('common.commit')}</dt>
                <dd>
                  <CommitFilesLink
                    sha={_props.run.sha}
                    href={model.commitFilesHref(_props.run)}
                  />
                </dd>
              </div>
            )}
            {(_props.run.source || iid.value !== null) && (
              <div>
                <dt>{t('pipelines.source')}</dt>
                <dd class="flex flex-wrap items-baseline gap-x-2">
                  {_props.run.source &&
                    (_props.run.source !== 'merge_request_event' ||
                      iid.value === null) && (
                      <span>{pipelineSourceLabel(_props.run.source)}</span>
                    )}
                  {iid.value !== null && (
                    <MergeRequestLink
                      iid={iid.value}
                      className="cursor-pointer text-fg-link underline underline-offset-2"
                      onOpen={(id) => {
                        model.closeDetails();
                        list.value.openMergeRequest(id);
                      }}
                    />
                  )}
                </dd>
              </div>
            )}
            {author.value && (
              <div>
                <dt>{t('pipelines.author')}</dt>
                <dd>
                  <GitlabUserPopover
                    className="[&:is(button)]:text-fg-link"
                    user={user.value}
                  >
                    {author.value}
                  </GitlabUserPopover>
                </dd>
              </div>
            )}
            <div>
              <dt>{t('common.updated')}</dt>
              <dd>
                <DateTime
                  value={_props.run.updated_at || _props.run.created_at}
                />
              </dd>
            </div>
            {duration.value && (
              <div>
                <dt>{t('pipelines.duration')}</dt>
                <dd>{duration.value}</dd>
              </div>
            )}
          </dl>
          {(list.value.actionError || model.jobActionError) && (
            <p
              role="alert"
              class="mt-3 whitespace-pre-line text-[var(--color-danger-fg)] text-sm"
            >
              {[list.value.actionError, model.jobActionError]
                .filter(Boolean)
                .join('\n')}
            </p>
          )}
        </>
      }
      actions={<RunAction model={model} run={_props.run} />}
      jobControls={{
        allowStatusFallback: list.value.canManageJobs,
        blocked: list.value.busyPipelineId === _props.run.id,
        pendingAction: model.pendingJobAction,
        run: model.runJobs,
      }}
    />
  );
};
