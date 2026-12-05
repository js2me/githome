import { observer } from 'mobx-react-lite';
import { Link } from 'mobx-route/react';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { JobLog } from '@/widgets/pipeline-card';
import type { ProjectResourcePageVM } from '../../model/vm';

export const JobDetail = observer(
  ({ model }: { model: ProjectResourcePageVM }) => {
    const { job, projectId, links } = model;
    if (!job || !projectId) return null;
    const pipeline = links?.pipeline(job.pipeline);
    const commit = links?.commit(job.commit?.id);
    const branch = links?.branch(job.ref);
    return (
      <>
        <h2 className="break-words font-semibold text-2xl">
          {job.name} <span className="text-fg-muted">#{job.id}</span>
        </h2>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <PipelineStatus status={job.status} />
          <span>{job.stage}</span>
          {pipeline && (
            <Link className="text-fg-link hover:underline" href={pipeline}>
              {t('environments.pipeline', { id: job.pipeline?.id })}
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
              href={links?.commitFiles(job.commit.id)}
            />
          )}
          {branch && (
            <Link className="text-fg-link hover:underline" href={branch}>
              {job.ref}
            </Link>
          )}
        </div>
        {job.failure_reason && (
          <p className="text-fg-muted text-sm">{job.failure_reason}</p>
        )}
        <JobLog
          key={`${projectId}:${job.id}`}
          projectId={projectId}
          jobId={job.id}
          status={job.status}
          name={job.name}
        />
      </>
    );
  },
);
