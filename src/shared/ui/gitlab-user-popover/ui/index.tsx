import type { HTMLAttributes } from 'react';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  parseUserReference,
  userReference,
} from '@/shared/lib/navigation/user-profile';
import { useGitLabConnection } from '@/shared/ui/gitlab-connection-provider/ui';
import { ConnectedUserPopover } from './components/connected-user-popover';

export function GitlabUserPopover({
  user,
  connection,
  ...props
}: HTMLAttributes<HTMLElement> & {
  user?: { id?: number; username?: string | null } | null;
  connection?: GitLabConnection | null;
}) {
  const activeConnection = useGitLabConnection();
  const account = connection ?? activeConnection;
  const target = parseUserReference(userReference(user));
  if (
    !account ||
    !target ||
    (account.provider && account.provider !== 'gitlab')
  ) {
    return <span {...props} />;
  }
  return (
    <ConnectedUserPopover {...props} connection={account} target={target} />
  );
}
