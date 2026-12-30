import { makeIdentIconDataUrl } from 'gologen';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
export const ProjectAvatar = (props: {
  id: number;
  avatarUrl?: string | null;
  name: string;
  className: string;
  connection?: GitLabConnection | null;
}) => {
  return (
    <>
      {props.avatarUrl ? (
        <GitlabAvatar
          className={props.className}
          avatarUrl={props.avatarUrl}
          resource={{ kind: 'projects', id: props.id }}
          name={props.name}
          connection={props.connection}
        />
      ) : (
        <img
          class={props.className}
          src={makeIdentIconDataUrl(props.id)}
          alt=""
          title={props.name}
        />
      )}
    </>
  );
};
