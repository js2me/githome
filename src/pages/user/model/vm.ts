import { WorkspaceVM } from '@/features/workspace-navigation';
import { getUserProfile } from '@/shared/api/gitlab/endpoints/get-user-profile';
import { createGitlabApiQuery } from '@/shared/api/gitlab/queries/core/create-query';
import { gitlabRestResourceKey } from '@/shared/api/gitlab/queries/core/keys';
import { parseUserReference } from '@/shared/lib/navigation/user-profile';

export class UserPageVM extends WorkspaceVM {
  get connection() {
    return this.globals.stores.settings.activeConnection;
  }

  get target() {
    return parseUserReference(this.globals.routes.user.params?.userRef);
  }

  readonly profile = createGitlabApiQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => this.target,
    queryKey: ({ connection, id, username }) => [
      ...gitlabRestResourceKey(connection, '/users'),
      'profile',
      id ?? username?.toLowerCase(),
    ],
    queryFn: ({ connection, signal, ...target }) =>
      getUserProfile(connection, target, signal),
    queryOptions: { retry: false },
  });

  retry = () => void this.profile.refetch();
}
