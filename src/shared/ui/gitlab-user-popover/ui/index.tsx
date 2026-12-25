import { type JSX, Show, splitProps } from 'solid-js';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  parseUserReference,
  userReference,
} from '@/shared/lib/navigation/user-profile';
import { useGitLabConnection } from '@/shared/ui/gitlab-connection-provider/ui';
import { ConnectedUserPopover } from './components/connected-user-popover';
export function GitlabUserPopover(
  props: Omit<JSX.HTMLAttributes<HTMLElement>, 'onClick'> & {
    onClick?: JSX.EventHandler<HTMLElement, MouseEvent>;
    className?: string;
  } & {
    user?: {
      id?: number;
      username?: string | null;
    } | null;
    connection?: GitLabConnection | null;
  },
) {
  const [, rest] = splitProps(props, ['user', 'connection']);
  const activeConnection = useGitLabConnection();
  const profile = () => {
    const connection = props.connection ?? activeConnection();
    if (
      !connection ||
      (connection.provider && connection.provider !== 'gitlab')
    )
      return;
    const target = parseUserReference(userReference(props.user));
    return target ? { connection, target } : undefined;
  };
  return (
    <Show when={profile()} fallback={<span {...rest} />}>
      {(user) => (
        <ConnectedUserPopover
          {...rest}
          connection={user().connection}
          target={user().target}
        />
      )}
    </Show>
  );
}
