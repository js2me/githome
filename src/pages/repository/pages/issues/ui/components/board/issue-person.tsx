import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
export function IssuePerson(props: {
  user: {
    id?: number;
    name?: string;
    username?: string;
    avatar_url?: string | null;
  };
  connection: GitLabConnection;
  role?: string;
}) {
  return (
    <>
      {(() => {
        const name = props.user.name || props.user.username;
        if (!name) return null;
        return (
          <GitlabUserPopover
            className="issue-person"
            title={props.role ? `${props.role} · ${name}` : name}
            user={props.user}
            connection={props.connection}
          >
            <GitlabAvatar
              className="issue-person-avatar"
              name={name}
              avatarUrl={props.user.avatar_url}
              connection={props.connection}
            />
            <span class="min-w-0 break-words">{name}</span>
          </GitlabUserPopover>
        );
      })()}
    </>
  );
}
