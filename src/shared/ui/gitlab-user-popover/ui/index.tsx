import { type JSX, splitProps } from 'solid-js';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  parseUserReference,
  userReference,
} from '@/shared/lib/navigation/user-profile';
import { derived } from '@/shared/lib/solid/dom';
import { useGitLabConnection } from '@/shared/ui/gitlab-connection-provider/ui';
import { ConnectedUserPopover } from './components/connected-user-popover';
export function GitlabUserPopover(
  _props: Omit<JSX.HTMLAttributes<HTMLElement>, 'onClick'> & {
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
  const [, props] = splitProps(_props, ['user', 'connection']);
  const activeConnection = useGitLabConnection();
  const account = derived(() => _props.connection ?? activeConnection());
  const target = derived(() => parseUserReference(userReference(_props.user)));
  return (
    <>
      {(() => {
        if (
          !account.value ||
          !target.value ||
          (account.value.provider && account.value.provider !== 'gitlab')
        ) {
          return <span {...props} />;
        }
        return (
          <ConnectedUserPopover
            {...props}
            connection={account.value}
            target={target.value}
          />
        );
      })()}
    </>
  );
}
