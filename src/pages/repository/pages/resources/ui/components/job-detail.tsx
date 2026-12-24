import { For } from 'solid-js';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { JobLog } from '@/widgets/pipeline-card';
import type { ProjectResourcePageVM } from '../../model/vm';
export const JobDetail = ({ model }: { model: ProjectResourcePageVM }) => {
  return (
    <>
      {(() => {
        if (!model.job || !model.projectId) return null;
        const pipeline = model.links?.pipeline(model.job.pipeline);
        const commit = model.links?.commit(model.job.commit?.id);
        const branch = model.links?.branch(model.job.ref);
        return (
          <>
            <h2 class="break-words font-semibold text-2xl">
              {model.job.name}{' '}
              <span class="text-fg-muted">#{model.job.id}</span>
            </h2>
            <div class="flex flex-wrap items-center gap-3 text-sm">
              <PipelineStatus status={model.job.status} />
              <span>{model.job.stage}</span>
              {pipeline && (
                <Link className="text-fg-link hover:underline" href={pipeline}>
                  {t('environments.pipeline', {
                    id: model.job.pipeline?.id,
                  })}
                </Link>
              )}
              {commit && model.job.commit?.title && (
                <Link className="text-fg-link hover:underline" href={commit}>
                  {model.job.commit.title}
                </Link>
              )}
              {model.job.commit?.id && (
                <CommitFilesLink
                  sha={model.job.commit.id}
                  href={model.links?.commitFiles(model.job.commit.id)}
                />
              )}
              {branch && (
                <Link className="text-fg-link hover:underline" href={branch}>
                  {model.job.ref}
                </Link>
              )}
            </div>
            {model.job.failure_reason && (
              <p class="text-fg-muted text-sm">{model.job.failure_reason}</p>
            )}
            <For each={[`${model.projectId}:${model.job.id}`]}>
              {() => (
                <JobLog
                  projectId={model.projectId!}
                  jobId={model.job!.id}
                  status={model.job!.status}
                  name={model.job!.name}
                />
              )}
            </For>
          </>
        );
      })()}
    </>
  );
};
