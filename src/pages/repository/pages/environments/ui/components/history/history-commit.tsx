import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
import type { EnvironmentDeployment } from '@/shared/api/gitlab/endpoints/environments/types';
import { t } from '@/shared/lib/i18n';
import { BranchesDown, CodeCommit, Tag } from '@/shared/lib/solid/icons';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { CopyControl } from '@/widgets/request-review/ui/components/header/copy-control';
import type { DeploymentHistoryVM } from '../../../model/history/deployment-history';
import { HistoryAvatar } from './history-avatar';
export const HistoryCommit = (props: {
  deployment: EnvironmentDeployment;
  base: string;
}) => {
  const model = useViewModel<DeploymentHistoryVM>();

  const commit = () =>
    props.deployment.commit ?? props.deployment.deployable?.commit;
  const sha = () => props.deployment.sha ?? commit()?.id ?? commit()?.short_id;
  const href = createMemo(() =>
    model.links.commit(sha(), commit()?.commit_path),
  );
  const ref = () =>
    typeof props.deployment.ref === 'string'
      ? props.deployment.ref
      : props.deployment.ref?.name;
  const refHref = createMemo(() => model.links.branch(ref()));
  const author = createMemo(() => {
    const current = commit();
    if (current?.author) return current.author;
    return current?.author_name
      ? { id: 0, username: '', name: current.author_name }
      : null;
  });
  const RefIcon =
    props.deployment.tag || props.deployment.deployable?.tag
      ? Tag
      : BranchesDown;
  return (
    <div class="grid min-w-0 gap-1">
      {href() && commit()?.title ? (
        <Link
          className="deployment-link block truncate"
          href={href()}
          title={commit()?.title}
        >
          {commit()?.title}
        </Link>
      ) : (
        commit()?.title
      )}
      <div class="flex min-w-0 flex-wrap items-center gap-1">
        {refHref() && (
          <Link
            className="deployment-ref deployment-link"
            href={refHref()}
            title={ref()}
          >
            <RefIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{ref()}</span>
          </Link>
        )}
        <Show when={sha()}>
          {(commitSha) => (
            <span class="deployment-ref">
              <CodeCommit className="size-3.5" aria-hidden="true" />
              <CommitFilesLink
                sha={commitSha()}
                label={commit()?.short_id}
                href={model.links.commitFiles(
                  commitSha(),
                  commit()?.commit_path,
                )}
              />
              <CopyControl
                value={commitSha()}
                label={t('environments.copySha')}
                iconOnly
              />
            </span>
          )}
        </Show>
        <HistoryAvatar
          actor={author()}
          base={props.base}
          href={model.links.user(author())}
          compact
        />
      </div>
    </div>
  );
};
