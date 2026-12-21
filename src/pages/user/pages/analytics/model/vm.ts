import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { parseUserReference } from '@/shared/lib/navigation/user-profile';

export class UserAnalyticsPageVM extends WorkspaceVM {
  get target() {
    return parseUserReference(
      this.globals.routes.userAnalytics.params?.userRef,
    );
  }
}
