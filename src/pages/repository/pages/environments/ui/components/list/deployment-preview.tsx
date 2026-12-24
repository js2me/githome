import { PipelineStatus } from '@/entities/gitlab-pipelines';
import type { EnvironmentDeployment } from '@/shared/api/gitlab/endpoints/environments/types';
import { httpLink } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { getLocale, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { CodeCommit, Gear, Tag } from '@/shared/lib/solid/icons';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { CopyControl } from '@/widgets/request-review/ui/components/header/copy-control';
import type { EnvironmentsPageVM } from '../../../model/list/environments-page';
import { environmentLink } from './style';
export const DeploymentPreview = (_props: {
  item: EnvironmentDeployment;
  model: EnvironmentsPageVM;
  environmentId: number;
}) => {
  const model = _props.model;
  const connection = derived(() => model.connection);
  return (
    <>
      {(() => {
        if (!connection.value) return null;
        const {
          commit,
          sha,
          user,
          avatar,
          date,
          ref,
          tag,
          waiting,
          commitUser,
        } = previewData(_props.item, connection.value.gitlabUrl);
        const status = (
          <span class="environments-badge" data-status={_props.item.status}>
            {waiting ? (
              <>
                <Gear className="size-3.5" aria-hidden="true" />
                {t('environments.waiting')}
              </>
            ) : (
              <PipelineStatus status={_props.item.status} />
            )}
          </span>
        );
        const pipeline = _props.item.deployable?.pipeline;
        const links = model.links;
        const pipelineHref = links?.pipeline(pipeline);
        const statusHref = links?.deployment(
          _props.item.id,
          _props.environmentId,
        );
        const commitHref = links?.commit(sha, commit?.commit_path);
        const userHref = links?.user(user);
        const refHref = links?.branch(ref);
        return (
          <li class="min-w-0 [overflow-wrap:anywhere]">
            <div class="mb-1 flex flex-wrap items-center gap-2">
              {statusHref ? (
                <Link className="hover:underline" href={statusHref}>
                  {status}
                </Link>
              ) : pipelineHref ? (
                <Link className="hover:underline" href={pipelineHref}>
                  {status}
                </Link>
              ) : (
                status
              )}
              {_props.item.is_last && (
                <span class="environments-badge !bg-[var(--glass-selected)] text-fg-link">
                  {t('environments.latest')}
                </span>
              )}
            </div>
            <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
              {commitUser && (
                <span
                  title={commitUser.name}
                  class="inline-grid size-5 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--glass-selected)] text-xs"
                >
                  {avatar ? (
                    <img
                      src={avatar}
                      alt=""
                      class="size-full rounded-full object-cover"
                    />
                  ) : (
                    commitUser.name.slice(0, 1)
                  )}
                </span>
              )}
              {commitHref && commit?.title && (
                <Link className={environmentLink} href={commitHref}>
                  {commit.title}
                </Link>
              )}
              {sha && (
                <span class="inline-flex items-center gap-1">
                  <CodeCommit aria-hidden="true" className="size-4" />
                  <CommitFilesLink
                    sha={sha}
                    label={commit?.short_id}
                    href={links?.commitFiles(sha, commit?.commit_path)}
                  />
                  <CopyControl
                    value={sha}
                    label={t('environments.copySha')}
                    iconOnly
                  />
                </span>
              )}
              {(tag || !commit?.title) && ref && refHref && (
                <Link
                  className={`${environmentLink} inline-flex items-center gap-1 font-mono`}
                  href={refHref}
                >
                  {tag && <Tag aria-hidden="true" className="size-4" />}
                  {ref}
                </Link>
              )}
            </div>
            {(user || date) && (
              <p class="mt-0.5 text-fg-muted text-sm">
                {user
                  ? t('environments.triggeredBy')
                  : t('environments.triggeredOn')}{' '}
                {user &&
                  (userHref ? (
                    <Link className={environmentLink} href={userHref}>
                      @{user.username}
                    </Link>
                  ) : (
                    <span>@{user.username}</span>
                  ))}
                {user && date && <> {t('environments.onDate')} </>}
                {date && (
                  <time dateTime={date.toISOString()}>
                    {date.toLocaleString(getLocale(), {
                      dateStyle: 'long',
                      timeStyle: 'long',
                    })}
                  </time>
                )}
              </p>
            )}
          </li>
        );
      })()}
    </>
  );
};
function previewData(item: EnvironmentDeployment, gitlabUrl: string) {
  const base = normalizeGitlabBaseUrl(gitlabUrl);
  const commit = item.commit ?? item.deployable?.commit;
  const sha = item.sha ?? commit?.id ?? commit?.short_id;
  const user = item.user;
  const time =
    item.deployed_at ??
    item.deployable?.finished_at ??
    item.created_at ??
    item.updated_at;
  const date = time ? new Date(time) : null;
  const ref = typeof item.ref === 'string' ? item.ref : item.ref?.name;
  const tag = item.tag || item.deployable?.tag;
  const waiting = [
    'created',
    'pending',
    'manual',
    'blocked',
    'scheduled',
  ].includes(item.status);
  const commitUser = commit?.author ?? user;
  const rawAvatar = commitUser?.avatar_url;
  const avatar = rawAvatar?.startsWith('data:image/svg+xml,')
    ? rawAvatar
    : httpLink(rawAvatar, base);
  return {
    commit,
    sha,
    user,
    avatar,
    date: date && Number.isFinite(date.getTime()) ? date : null,
    ref,
    tag,
    waiting,
    commitUser,
  };
}
