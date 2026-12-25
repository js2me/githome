import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import type { EnvironmentJob } from '@/shared/api/gitlab/endpoints/environments/types';
import { Link as LinkIcon } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import type { DeploymentHistoryVM } from '../../../model/history/deployment-history';
export const HistoryJob = (props: { job?: EnvironmentJob | null }) => {
  const model = useViewModel<DeploymentHistoryVM>();

  return (
    <Show when={props.job} keyed>
      {(job) => {
        const jobLabel = job.id ? `${job.name} (#${job.id})` : job.name;

        return (
          <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 [overflow-wrap:anywhere]">
            <Show when={model.links.job(job)} fallback={jobLabel}>
              {(href) => (
                <Link className="deployment-link" href={href()}>
                  {jobLabel}
                </Link>
              )}
            </Show>
            <Show when={model.links.pipeline(job.pipeline)}>
              {(href) => (
                <Link
                  className="deployment-link inline-flex items-center gap-0.5"
                  href={href()}
                >
                  <LinkIcon className="size-3.5 shrink-0" aria-hidden="true" />#
                  {job.pipeline?.id}
                </Link>
              )}
            </Show>
          </div>
        );
      }}
    </Show>
  );
};
