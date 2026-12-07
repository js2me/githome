import { getUserProfile } from '@/shared/api/gitlab/endpoints/get-user-profile';
import { gitlabRestResourceKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { parseUserReference } from '@/shared/lib/navigation/user-profile';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';
import { VM } from '@/shared/lib/view-models/vm';

interface UserProfilePayload {
  connection: GitLabConnection | null;
  target: ReturnType<typeof parseUserReference>;
  compact?: boolean;
}

export class UserProfileVM extends VM<UserProfilePayload> {
  readonly profile = createScopedQuery({
    abortSignal: this.unmountSignal,
    scope: () => {
      const { connection, target } = this.payload;
      return connection && target ? { connection, target } : null;
    },
    disabledKey: ['gitlab-api', null],
    queryKey: ({ connection, target }) => [
      ...gitlabRestResourceKey(connection, '/users'),
      'profile',
      target.id ?? target.username?.toLowerCase(),
    ],
    queryFn: ({ connection, target }, signal) =>
      getUserProfile(connection, target, signal),
    queryOptions: { retry: false },
  });

  readonly retry = () => void this.profile.refetch();
}
