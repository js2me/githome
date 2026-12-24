import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { derived } from '@/shared/lib/solid/dom';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
export function IssuePerson(_props: {
  user: {
    id?: number;
    name?: string;
    username?: string;
    avatar_url?: string | null;
  };
  connection: GitLabConnection;
  role?: string;
}) {
  const name = derived(() => _props.user.name || _props.user.username);
  return (
    <>
      {(() => {
        if (!name.value) return null;
        return (
          <GitlabUserPopover
            className="issue-person"
            title={_props.role ? `${_props.role} · ${name.value}` : name.value}
            user={_props.user}
            connection={_props.connection}
          >
            <GitlabAvatar
              className="issue-person-avatar"
              name={name.value}
              avatarUrl={_props.user.avatar_url}
              connection={_props.connection}
            />
            <span class="min-w-0 break-words">{name.value}</span>
          </GitlabUserPopover>
        );
      })()}
    </>
  );
}
