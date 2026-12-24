import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { Timestamp } from '@/widgets/request-review/ui/components/header/timestamp';
import type { ProjectResourcePageVM } from '../../model/vm';
export const DeploymentDetail = ({
  model,
}: {
  model: ProjectResourcePageVM;
}) => {
  return (
    <>
      {(() => {
        if (!model.deployment) return null;
        const { links, environmentHref } = model;
        const job = links?.job(model.deployment.deployable);
        const commit =
          model.deployment.commit ?? model.deployment.deployable?.commit;
        const commitDetails = links?.commit(
          model.deployment.sha,
          commit?.commit_path,
        );
        const sha = model.deployment.sha ?? commit?.id ?? commit?.short_id;
        const user = links?.user(model.deployment.user);
        const pipeline = links?.pipeline(model.deployment.deployable?.pipeline);
        return (
          <article class="glass-panel max-w-3xl space-y-3 rounded-xl p-5">
            <h2 class="font-semibold text-2xl">
              {t('environments.deployment', {
                id: model.deployment.iid ?? model.deployment.id,
              })}
            </h2>
            <div class="flex flex-wrap items-center gap-3 text-sm">
              <PipelineStatus status={model.deployment.status} />
              {model.deployment.created_at && (
                <Timestamp value={model.deployment.created_at} />
              )}
              {user && (
                <Link className="text-fg-link hover:underline" href={user}>
                  @{model.deployment.user?.username}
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
                  {model.deployment.deployable?.name}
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
                    id: model.deployment.deployable?.pipeline?.id,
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
