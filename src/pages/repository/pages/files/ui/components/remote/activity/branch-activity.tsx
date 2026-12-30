import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines/ui';
import { t } from '@/shared/lib/i18n';
import { CodePullRequest } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import { FilesPageVM } from '../../../../model/vm';

export function BranchActivity(props: { name: string }) {
  const model = useViewModel(FilesPageVM);
  const { activity, operations } = model;
  const pipeline = () => activity.pipelines.get(props.name);
  const request = () => activity.requests.get(props.name);
  return (
    <Show when={request() || pipeline()}>
      <div class="repository-branch-activity">
        <Show when={request()}>
          {(item) => (
            <Link
              className="repository-branch-request"
              title={item().title}
              aria-label={`!${item().iid} · ${item().title}`}
              href={activity.requestHref(item().iid)}
              onClick={operations.close}
            >
              <CodePullRequest aria-hidden="true" />!{item().iid}
            </Link>
          )}
        </Show>
        <Show when={pipeline()}>
          {(item) => {
            const label = () =>
              [
                t('environments.pipeline', { id: item().id }),
                pipelineStatusLabel(item().status),
                item().sha?.slice(0, 8),
              ]
                .filter(Boolean)
                .join(' · ');
            return (
              <Link
                className="repository-branch-pipeline"
                title={label()}
                aria-label={label()}
                href={activity.pipelineHref(item().id)}
                onClick={operations.close}
              >
                <PipelineStatus status={item().status} iconOnly compact />
                <span>{pipelineStatusLabel(item().status)}</span>
              </Link>
            );
          }}
        </Show>
      </div>
    </Show>
  );
}
