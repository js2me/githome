import type { EnvironmentJob } from '@/shared/api/gitlab/endpoints/environments/types';
import { Link as LinkIcon } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import type { DeploymentHistoryVM } from '../../../model/history/deployment-history';
export const HistoryJob = (props: {
  job?: EnvironmentJob | null;
  model: DeploymentHistoryVM;
}) => {
  const model = props.model;
  return (
    <>
      {(() => {
        if (!props.job) return null;
        const jobHref = model.links.job(props.job);
        const jobLabel = props.job.id
          ? `${props.job.name} (#${props.job.id})`
          : props.job.name;
        const pipelineHref = model.links.pipeline(props.job.pipeline);
        return (
          <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 [overflow-wrap:anywhere]">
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
                <LinkIcon className="size-3.5 shrink-0" aria-hidden="true" />#
                {props.job.pipeline?.id}
              </Link>
            )}
          </div>
        );
      })()}
    </>
  );
};
