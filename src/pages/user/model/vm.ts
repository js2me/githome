import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { parseUserReference } from '@/shared/lib/navigation/user-profile';

export class UserPageVM extends WorkspaceVM {
  get connection() {
    return this.globals.stores.settings.activeConnection;
  }

  get target() {
    return parseUserReference(this.globals.routes.user.params?.userRef);
  }
}
