import { observer } from 'mobx-react-lite';
import { Link } from 'mobx-route/react';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Timestamp } from '@/widgets/request-review/ui/components/header/timestamp';
import type { ProjectResourcePageVM } from '../../model/vm';

export const DeploymentDetail = observer(
  ({ model }: { model: ProjectResourcePageVM }) => {
    const item = model.deployment;
    if (!item) return null;
    const { links, environmentHref } = model;
    const job = links?.job(item.deployable);
    const commit = item.commit ?? item.deployable?.commit;
    const commitDetails = links?.commit(item.sha, commit?.commit_path);
    const sha = item.sha ?? commit?.id ?? commit?.short_id;
    const user = links?.user(item.user);
    const pipeline = links?.pipeline(item.deployable?.pipeline);
    return (
      <article className="glass-panel max-w-3xl space-y-3 rounded-xl p-5">
        <h2 className="font-semibold text-2xl">
          {t('environments.deployment', { id: item.iid ?? item.id })}
        </h2>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <PipelineStatus status={item.status} />
          {item.created_at && <Timestamp value={item.created_at} />}
          {user && (
            <Link className="text-fg-link hover:underline" href={user}>
              @{item.user?.username}
            </Link>
          )}
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          {environmentHref && (
            <Link
              className="text-fg-link hover:underline"
              href={environmentHref}
            >
              {t('environments.history')}
            </Link>
          )}
          {job && (
            <Link className="text-fg-link hover:underline" href={job}>
              {item.deployable?.name}
            </Link>
          )}
          {commitDetails && commit?.title && (
            <Link className="text-fg-link hover:underline" href={commitDetails}>
              {commit.title}
            </Link>
          )}
          {sha && (
            <CommitFilesLink
              sha={sha}
              label={commit?.short_id}
              href={links?.commitFiles(sha, commit?.commit_path)}
            />
          )}
          {pipeline && (
            <Link className="text-fg-link hover:underline" href={pipeline}>
              {t('environments.pipeline', {
                id: item.deployable?.pipeline?.id,
              })}
            </Link>
          )}
        </div>
      </article>
    );
  },
);
