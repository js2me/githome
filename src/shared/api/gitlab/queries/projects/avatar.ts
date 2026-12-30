import { queryClient } from 'mobx-tanstack-query/preset';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  type AvatarSubject,
  avatarPath,
  avatarReference,
} from '../../endpoints/projects/avatar/read';
import type { AvatarSnapshot } from '../../endpoints/projects/avatar/write';
import { gitlabConnectionKey } from '../core/keys';
import { refreshAfterWrite } from '../core/refresh-after-write';

export function avatarKey(
  connection: GitLabConnection,
  subject: AvatarSubject,
  url?: string,
) {
  const key = [
    'gitlab-avatar',
    ...gitlabConnectionKey(connection),
    avatarPath(subject),
  ] as const;
  return url ? [...key, avatarReference(connection, url)] : key;
}

export function refreshAvatar(
  connection: GitLabConnection,
  subject: AvatarSubject,
  result?: AvatarSnapshot,
) {
  const queryKey = avatarKey(connection, subject);
  if (result?.image && result.address) {
    void queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData(
      avatarKey(connection, subject, result.address),
      result.image,
    );
  } else if (result) {
    void queryClient.resetQueries({ queryKey });
  } else refreshAfterWrite({ queryKey });
}
