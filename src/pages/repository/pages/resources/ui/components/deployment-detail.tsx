import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { Timestamp } from '@/widgets/request-review/ui/components/header/timestamp';
import type { ProjectResourcePageVM } from '../../model/vm';
export const DeploymentDetail = ({
  model,
}: {
  model: ProjectResourcePageVM;
}) => {
  const item = derived(() => model.deployment);
  return (
    <>
      {(() => {
        if (!item.value) return null;
        const { links, environmentHref } = model;
        const job = links?.job(item.value.deployable);
        const commit = item.value.commit ?? item.value.deployable?.commit;
        const commitDetails = links?.commit(
          item.value.sha,
          commit?.commit_path,
        );
        const sha = item.value.sha ?? commit?.id ?? commit?.short_id;
        const user = links?.user(item.value.user);
        const pipeline = links?.pipeline(item.value.deployable?.pipeline);
        return (
          <article class="glass-panel max-w-3xl space-y-3 rounded-xl p-5">
            <h2 class="font-semibold text-2xl">
              {t('environments.deployment', {
                id: item.value.iid ?? item.value.id,
              })}
            </h2>
            <div class="flex flex-wrap items-center gap-3 text-sm">
              <PipelineStatus status={item.value.status} />
              {item.value.created_at && (
                <Timestamp value={item.value.created_at} />
              )}
              {user && (
                <Link className="text-fg-link hover:underline" href={user}>
                  @{item.value.user?.username}
                </Link>
              )}
            </div>
            <div class="flex flex-wrap gap-3 text-sm">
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
                  {item.value.deployable?.name}
                </Link>
              )}
              {commitDetails && commit?.title && (
                <Link
                  className="text-fg-link hover:underline"
                  href={commitDetails}
                >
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
                    id: item.value.deployable?.pipeline?.id,
                  })}
                </Link>
              )}
            </div>
          </article>
        );
      })()}
    </>
  );
};
