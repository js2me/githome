import type { JSX } from 'solid-js';
import type { GitLabGroupDC } from '@/shared/api/gitlab/data-contracts';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';

export function GroupAvatar(props: {
  group?: Pick<GitLabGroupDC, 'id' | 'name' | 'avatar_url'>;
  className: string;
  children: JSX.Element;
}) {
  return (
    <>
      {props.group?.avatar_url ? (
        <GitlabAvatar
          className={props.className}
          avatarUrl={props.group.avatar_url}
          name={props.group.name}
          resource={{ kind: 'groups', id: props.group.id }}
        />
      ) : (
        props.children
      )}
    </>
  );
}
