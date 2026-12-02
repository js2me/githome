import { observer } from 'mobx-react-lite';
import { httpLink } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import type { ProjectResourcePageVM } from '../model/page';

export const UserDetail = observer(
  ({ model }: { model: ProjectResourcePageVM }) => {
    const { user, connection } = model;
    if (!user || !connection) return null;
    const avatar = user.avatar_url?.startsWith('data:image/svg+xml,')
      ? user.avatar_url
      : httpLink(user.avatar_url, normalizeGitlabBaseUrl(connection.gitlabUrl));
    return (
      <article className="glass-panel max-w-2xl space-y-4 rounded-xl p-5">
        <header className="flex flex-wrap items-center gap-4">
          {avatar && (
            <img
              src={avatar}
              alt=""
              className="size-16 rounded-full object-cover"
            />
          )}
          <div>
            <h2 className="break-words font-semibold text-2xl">{user.name}</h2>
            <p className="text-fg-muted">@{user.username}</p>
          </div>
        </header>
        {user.bio && (
          <p className="whitespace-pre-wrap break-words">{user.bio}</p>
        )}
        {[user.organization, user.location, user.public_email]
          .filter(Boolean)
          .map((item) => (
            <p key={item} className="break-words text-fg-muted text-sm">
              {item}
            </p>
          ))}
      </article>
    );
  },
);
