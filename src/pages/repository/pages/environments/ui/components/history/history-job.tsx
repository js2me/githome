import { Link as LinkIcon } from '@gravity-ui/icons';
import { Link } from 'mobx-route/react';
import type { EnvironmentJob } from '@/shared/api/gitlab/endpoints/environments/types';
import type { DeploymentHistoryVM } from '../../../model/history/deployment-history';

export const HistoryJob = ({
  job,
  model,
}: {
  job?: EnvironmentJob | null;
  model: DeploymentHistoryVM;
}) => {
  if (!job) return null;
  const jobHref = model.links.job(job);
  const jobLabel = job.id ? `${job.name} (#${job.id})` : job.name;
  const pipelineHref = model.links.pipeline(job.pipeline);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 [overflow-wrap:anywhere]">
      {jobHref ? (
        <Link className="deployment-link" href={jobHref}>
          {jobLabel}
        </Link>
      ) : (
        jobLabel
      )}
      {pipelineHref && (
        <Link
          className="deployment-link inline-flex items-center gap-0.5"
          href={pipelineHref}
        >
          <LinkIcon className="size-3.5 shrink-0" aria-hidden />#
          {job.pipeline?.id}
        </Link>
      )}
    </div>
  );
};
