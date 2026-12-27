import { actionBound, computed } from '@xmob/core';
import type { Subscription } from '@/entities/notifications/model/subscription';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { accountQuery } from '@/shared/lib/navigation/account-location';

export class NotificationSettingsVM extends WorkspaceVM<{
  onNavigate: () => void;
}> {
  @computed get permission() {
    const { platform, state } = this.globals.stores.notifications;
    return platform ? state?.permission : 'unsupported';
  }

  @computed get readError() {
    const store = this.globals.stores.notifications;
    return store.enabled && (store.state?.readError || store.failures.size > 0);
  }

  @computed get groups() {
    const { notifications, settings } = this.globals.stores;
    return settings.connectionOptions
      .map(({ id, label }) => ({
        id,
        label,
        projects: notifications.projects
          .filter((item) => item.connectionId === id)
          .sort((a, b) => a.path.localeCompare(b.path)),
      }))
      .filter((group) => group.projects.length);
  }
  override willMount() {
    const store = this.globals.stores.notifications;
    void store.refresh();
    window.addEventListener('focus', store.refresh, {
      signal: this.unmountSignal,
    });
  }
  @actionBound open(item: Subscription) {
    this.payload.onNavigate();
    this.globals.navigation.mergeRequests.rememberReviewPosition();
    void this.globals.routes.projectSettings.open(
      { projectId: String(item.projectId) },
      {
        mergeQuery: false,
        query: { ...accountQuery(item.connectionId), section: 'notifications' },
      },
    );
  }
}
