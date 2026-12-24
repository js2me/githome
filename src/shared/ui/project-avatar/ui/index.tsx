import { makeIdentIconDataUrl } from 'gologen';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
export const ProjectAvatar = (_props: {
  id: number;
  avatarUrl?: string | null;
  name: string;
  className: string;
  connection?: GitLabConnection | null;
}) => {
  return (
    <>
      {(() => {
        if (_props.avatarUrl) {
          return (
            <GitlabAvatar
              className={_props.className}
              avatarUrl={_props.avatarUrl}
              name={_props.name}
              connection={_props.connection}
            />
          );
        }
        return (
          <img
            class={_props.className}
            src={makeIdentIconDataUrl(_props.id)}
            alt=""
            title={_props.name}
          />
        );
      })()}
    </>
  );
};
