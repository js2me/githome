import { createMemo, type JSX, splitProps } from 'solid-js';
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
  const reference = createMemo(() => userReference(props.user));
  return (
    <>
      {(() => {
        const account = props.connection ?? activeConnection();
        const target = parseUserReference(reference());
        if (
          !account ||
          !target ||
          (account.provider && account.provider !== 'gitlab')
        ) {
          return <span {...rest} />;
        }
        return (
          <ConnectedUserPopover
            {...rest}
            connection={account}
            target={target}
          />
        );
      })()}
    </>
  );
}
