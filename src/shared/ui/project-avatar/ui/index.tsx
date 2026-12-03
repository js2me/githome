import { makeIdentIconDataUrl } from 'gologen';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';

export const ProjectAvatar = ({
  id,
  avatarUrl,
  name,
  className,
  connection,
}: {
  id: number;
  avatarUrl?: string | null;
  name: string;
  className: string;
  connection?: GitLabConnection | null;
}) => {
  if (avatarUrl) {
    return (
      <GitlabAvatar
        className={className}
        avatarUrl={avatarUrl}
        name={name}
        connection={connection}
      />
    );
  }

  return (
    <img
      className={className}
      src={makeIdentIconDataUrl(id)}
      alt=""
      title={name}
    />
  );
};
