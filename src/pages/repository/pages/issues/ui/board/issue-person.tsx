import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar';

export function IssuePerson({
  user,
  connection,
  role,
}: {
  user: { name?: string; username?: string; avatar_url?: string | null };
  connection: GitLabConnection;
  role?: string;
}) {
  const name = user.name || user.username;
  if (!name) return null;
  return (
    <span className="issue-person" title={role ? `${role} · ${name}` : name}>
      <GitlabAvatar
        className="issue-person-avatar"
        name={name}
        avatarUrl={user.avatar_url}
        connection={connection}
      />
      <span className="min-w-0 break-words">{name}</span>
    </span>
  );
}
