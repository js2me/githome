import type { EnvironmentDeployment } from '@/shared/api/gitlab/endpoints/environments/types';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { BranchesDown, CodeCommit, Tag } from '@/shared/lib/solid/icons';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { CopyControl } from '@/widgets/request-review/ui/components/header/copy-control';
import type { DeploymentHistoryVM } from '../../../model/history/deployment-history';
import { HistoryAvatar } from './history-avatar';
export const HistoryCommit = (_props: {
  deployment: EnvironmentDeployment;
  base: string;
  model: DeploymentHistoryVM;
}) => {
  const model = _props.model;
  const commit = derived(
    () => _props.deployment.commit ?? _props.deployment.deployable?.commit,
  );
  const sha = derived(
    () => _props.deployment.sha ?? commit.value?.id ?? commit.value?.short_id,
  );
  const href = derived(() =>
    model.links.commit(sha.value, commit.value?.commit_path),
  );
  const title = derived(() => commit.value?.title);
  const ref = derived(() =>
    typeof _props.deployment.ref === 'string'
      ? _props.deployment.ref
      : _props.deployment.ref?.name,
  );
  const refHref = derived(() => model.links.branch(ref.value));
  const author = derived(
    () =>
      commit.value?.author ??
      (commit.value?.author_name
        ? {
            id: 0,
            username: '',
            name: commit.value.author_name,
          }
        : null),
  );
  const RefIcon =
    _props.deployment.tag || _props.deployment.deployable?.tag
      ? Tag
      : BranchesDown;
  return (
    <div class="grid min-w-0 gap-1">
      {href.value && title.value ? (
        <Link
          className="deployment-link block truncate"
          href={href.value}
          title={title.value}
        >
          {title.value}
        </Link>
      ) : (
        title.value
      )}
      <div class="flex min-w-0 flex-wrap items-center gap-1">
        {refHref.value && (
          <Link
            className="deployment-ref deployment-link"
            href={refHref.value}
            title={ref.value}
          >
            <RefIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{ref.value}</span>
          </Link>
        )}
        {sha.value && (
          <span class="deployment-ref">
            <CodeCommit className="size-3.5" aria-hidden="true" />
            <CommitFilesLink
              sha={sha.value}
              label={commit.value?.short_id}
              href={model.links.commitFiles(
                sha.value,
                commit.value?.commit_path,
              )}
            />
            <CopyControl
              value={sha.value}
              label={t('environments.copySha')}
              iconOnly
            />
          </span>
        )}
        <HistoryAvatar
          actor={author.value}
          base={_props.base}
          href={model.links.user(author.value)}
          compact
        />
      </div>
    </div>
  );
};
