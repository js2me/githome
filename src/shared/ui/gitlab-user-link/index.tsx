import { Link } from 'mobx-route/react';
import type { HTMLAttributes } from 'react';
import { cn } from '@/shared/lib/cn';
import { useGitLabConnection } from '@/shared/lib/gitlab/connection/connection-context';
import { userProfileHref } from '@/shared/lib/navigation/user-profile';

export function GitlabUserLink({
  user,
  connectionId,
  className,
  ...rest
}: HTMLAttributes<HTMLElement> & {
  user?: { id?: number; username?: string | null } | null;
  connectionId?: string;
}) {
  const connection = useGitLabConnection();
  const href = userProfileHref(connectionId ?? connection?.id, user);
  return href ? (
    <Link {...rest} href={href} className={cn(className, 'hover:underline')} />
  ) : (
    <span {...rest} className={className} />
  );
}
