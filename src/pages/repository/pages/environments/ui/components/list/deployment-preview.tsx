import { CodeCommit, Gear, Tag } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { Link } from 'mobx-route/react';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import type { EnvironmentDeployment } from '@/shared/api/gitlab/endpoints/environments/types';
import { httpLink } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { getLocale, t } from '@/shared/lib/i18n';
import { CopyControl } from '@/widgets/request-review/ui/components/header/copy-control';
import type { EnvironmentsPageVM } from '../../../model/list/environments-page';
import { environmentLink } from './style';

export const DeploymentPreview = observer(
  ({
    item,
    model,
    environmentId,
  }: {
    item: EnvironmentDeployment;
    model: EnvironmentsPageVM;
    environmentId: number;
  }) => {
    const connection = model.connection;
    if (!connection) return null;
    const {
      commit,
      sha,
      shortSha,
      user,
      avatar,
      date,
      ref,
      tag,
      waiting,
      commitUser,
    } = previewData(item, connection.gitlabUrl);

    const status = (
      <span className="environments-badge" data-status={item.status}>
        {waiting ? (
          <>
            <Gear className="size-3.5" aria-hidden />
            {t('environments.waiting')}
          </>
        ) : (
          <PipelineStatus status={item.status} />
        )}
      </span>
    );
    const pipeline = item.deployable?.pipeline;
    const links = model.links;
    const pipelineHref = links?.pipeline(pipeline);
    const statusHref = links?.deployment(item.id, environmentId);
    const commitHref = links?.commit(sha, commit?.commit_path);
    const userHref = links?.user(user);
    const refHref = links?.branch(ref);
    return (
      <li className="min-w-0 [overflow-wrap:anywhere]">
        <div className="mb-1 flex flex-wrap items-center gap-2">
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
          {item.is_last && (
            <span className="environments-badge !bg-[var(--glass-selected)] text-fg-link">
              {t('environments.latest')}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {commitUser && (
            <span
              title={commitUser.name}
              className="inline-grid size-5 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--glass-selected)] text-xs"
            >
              {avatar ? (
                <img
                  src={avatar}
                  alt=""
                  className="size-full rounded-full object-cover"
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
          {shortSha && (
            <span className="inline-flex items-center gap-1">
              <CodeCommit aria-hidden className="size-4" />
              {commitHref ? (
                <Link
                  className={`${environmentLink} font-mono`}
                  href={commitHref}
                >
                  {shortSha}
                </Link>
              ) : (
                <code>{shortSha}</code>
              )}
              <CopyControl
                value={sha ?? shortSha}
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
              {tag && <Tag aria-hidden className="size-4" />}
              {ref}
            </Link>
          )}
        </div>
        {(user || date) && (
          <p className="mt-0.5 text-fg-muted text-sm">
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
  },
);

function previewData(item: EnvironmentDeployment, gitlabUrl: string) {
  const base = normalizeGitlabBaseUrl(gitlabUrl);
  const commit = item.commit ?? item.deployable?.commit;
  const sha = item.sha;
  const shortSha = commit?.short_id ?? sha?.slice(0, 8);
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
    shortSha,
    user,
    avatar,
    date: date && Number.isFinite(date.getTime()) ? date : null,
    ref,
    tag,
    waiting,
    commitUser,
  };
}
