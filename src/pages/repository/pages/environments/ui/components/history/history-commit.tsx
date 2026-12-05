import { BranchesDown, CodeCommit, Tag } from '@gravity-ui/icons';
import { Link } from 'mobx-route/react';
import type { EnvironmentDeployment } from '@/shared/api/gitlab/endpoints/environments/types';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { CopyControl } from '@/widgets/request-review/ui/components/header/copy-control';
import type { DeploymentHistoryVM } from '../../../model/history/deployment-history';
import { HistoryAvatar } from './history-avatar';

export const HistoryCommit = ({
  deployment,
  base,
  model,
}: {
  deployment: EnvironmentDeployment;
  base: string;
  model: DeploymentHistoryVM;
}) => {
  const { deployable, tag } = deployment;
  const commit = deployment.commit ?? deployable?.commit;
  const sha = deployment.sha ?? commit?.id ?? commit?.short_id;
  const href = model.links.commit(sha, commit?.commit_path);
  const title = commit?.title;
  const ref =
    typeof deployment.ref === 'string' ? deployment.ref : deployment.ref?.name;
  const refHref = model.links.branch(ref);
  const author =
    commit?.author ??
    (commit?.author_name
      ? { id: 0, username: '', name: commit.author_name }
      : null);
  const RefIcon = tag || deployable?.tag ? Tag : BranchesDown;
  return (
    <div className="grid min-w-0 gap-1">
      {href && title ? (
        <Link
          className="deployment-link block truncate"
          href={href}
          title={title}
        >
          {title}
        </Link>
      ) : (
        title
      )}
      <div className="flex min-w-0 flex-wrap items-center gap-1">
        {refHref && (
          <Link
            className="deployment-ref deployment-link"
            href={refHref}
            title={ref}
          >
            <RefIcon className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{ref}</span>
          </Link>
        )}
        {sha && (
          <span className="deployment-ref">
            <CodeCommit className="size-3.5" aria-hidden />
            <CommitFilesLink
              sha={sha}
              label={commit?.short_id}
              href={model.links.commitFiles(sha, commit?.commit_path)}
            />
            <CopyControl
              value={sha}
              label={t('environments.copySha')}
              iconOnly
            />
          </span>
        )}
        <HistoryAvatar
          actor={author}
          base={base}
          href={model.links.user(author)}
          compact
        />
      </div>
    </div>
  );
};
