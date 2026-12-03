import type { GitLabUserProfile } from '@/shared/api/gitlab/endpoints/get-user-profile';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';

export function UserCard({ user }: { user: GitLabUserProfile }) {
  const details = [
    { key: 'job', value: user.job_title },
    { key: 'organization', value: user.organization },
    { key: 'location', value: user.location },
    { key: 'email', value: user.public_email },
  ];
  return (
    <article className="glass-panel w-full max-w-2xl space-y-4 rounded-xl p-5 sm:p-6">
      <header className="flex items-center gap-4">
        <GitlabAvatar
          className="size-16 shrink-0 rounded-full object-cover text-xl"
          name={user.name || user.username}
          avatarUrl={user.avatar_url}
        />
        <div className="min-w-0">
          <h1 className="break-words font-semibold text-2xl">
            {user.name || user.username}
          </h1>
          <p className="break-words text-fg-muted">
            @{user.username}
            {user.pronouns && ` · ${user.pronouns}`}
          </p>
        </div>
      </header>
      {user.bio && (
        <p className="whitespace-pre-wrap break-words">{user.bio}</p>
      )}
      {details.some(({ value }) => value) && (
        <ul className="space-y-1 break-words text-fg-muted text-sm">
          {details.map(({ key, value }) =>
            value ? <li key={key}>{value}</li> : null,
          )}
        </ul>
      )}
    </article>
  );
}
