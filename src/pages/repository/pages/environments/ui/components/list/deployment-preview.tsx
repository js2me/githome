import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import type { EnvironmentDeployment } from '@/shared/api/gitlab/endpoints/environments/types';
import { httpLink } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { getLocale, t } from '@/shared/lib/i18n';
import { CodeCommit, Gear, Tag } from '@/shared/lib/solid/icons';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { CopyControl } from '@/widgets/request-review/ui/components/header/copy-control';
import { EnvironmentsPageVM } from '../../../model/list/environments-page';
import { environmentLink } from './style';
export const DeploymentPreview = (props: {
  item: EnvironmentDeployment;
  environmentId: number;
}) => {
  const model = useViewModel(EnvironmentsPageVM);

  return (
    <Show
      when={
        model.connection &&
        previewData(
          props.item,
          model.connection.gitlabUrl,
          model.links,
          props.environmentId,
        )
      }
      keyed
    >
      {({
        commit,
        sha,
        user,
        avatar,
        date,
        ref,
        tag,
        waiting,
        commitUser,
        links,
        statusHref,
        commitHref,
        userHref,
        refHref,
      }) => {
        const status = (
          <span class="environments-badge" data-status={props.item.status}>
            {waiting ? (
              <>
                <Gear className="size-3.5" aria-hidden="true" />
                {t('environments.waiting')}
              </>
            ) : (
              <PipelineStatus status={props.item.status} />
            )}
          </span>
        );

        return (
          <li class="min-w-0 [overflow-wrap:anywhere]">
            <div class="mb-1 flex flex-wrap items-center gap-2">
              {statusHref ? (
                <Link className="hover:underline" href={statusHref}>
                  {status}
                </Link>
              ) : (
                status
              )}
              {props.item.is_last && (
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
      }}
    </Show>
  );
};
function previewData(
  item: EnvironmentDeployment,
  gitlabUrl: string,
  links: EnvironmentsPageVM['links'],
  environmentId: number,
) {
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
    links,
    statusHref:
      links?.deployment(item.id, environmentId) ??
      links?.pipeline(item.deployable?.pipeline),
    commitHref: links?.commit(sha, commit?.commit_path),
    userHref: links?.user(user),
    refHref: links?.branch(ref),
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
