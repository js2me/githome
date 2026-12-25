import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { JobLog } from '@/widgets/pipeline-card/ui/components/jobs/job-log';
import { ProjectResourcePageVM } from '../../model/vm';
export const JobDetail = () => {
  const model = useViewModel(ProjectResourcePageVM);

  return (
    <Show when={!!model.projectId && model.job} keyed>
      {(job) => {
        const pipeline = model.links?.pipeline(job.pipeline);
        const commit = model.links?.commit(job.commit?.id);
        const branch = model.links?.branch(job.ref);

        return (
          <>
            <h2 class="break-words font-semibold text-2xl">
              {job.name} <span class="text-fg-muted">#{job.id}</span>
            </h2>
            <div class="flex flex-wrap items-center gap-3 text-sm">
              <PipelineStatus status={job.status} />
              <span>{job.stage}</span>
              {pipeline && (
                <Link className="text-fg-link hover:underline" href={pipeline}>
                  {t('environments.pipeline', {
                    id: job.pipeline?.id,
                  })}
                </Link>
              )}
              {commit && job.commit?.title && (
                <Link className="text-fg-link hover:underline" href={commit}>
                  {job.commit.title}
                </Link>
              )}
              {job.commit?.id && (
                <CommitFilesLink
                  sha={job.commit.id}
                  href={model.links?.commitFiles(job.commit.id)}
                />
              )}
              {branch && (
                <Link className="text-fg-link hover:underline" href={branch}>
                  {job.ref}
                </Link>
              )}
            </div>
            {job.failure_reason && (
              <p class="text-fg-muted text-sm">{job.failure_reason}</p>
            )}
            <Show when={`${model.projectId}:${job.id}`} keyed>
              <JobLog
                projectId={model.projectId!}
                jobId={job.id}
                status={job.status}
                name={job.name}
              />
            </Show>
          </>
        );
      }}
    </Show>
  );
};
