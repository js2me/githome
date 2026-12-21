import { observer } from 'mobx-react-lite';
import { RouteView, RouteViewGroup } from 'mobx-route/react';
import { Suspense } from 'react';
import type { Workspace } from '@/features/workspace-navigation';
import { Layout } from '@/widgets/layout/ui';
import { GroupPage } from '../../routes/group-page';
import { HomePage } from '../../routes/home-page';
import { RepositoryPage } from '../../routes/repository-page';
import { UserAnalyticsPage } from '../../routes/user-analytics-page';
import { UserPage } from '../../routes/user-page';

export const Routing = observer(({ globals }: { globals: Workspace }) => {
  const account = globals.stores.settings.activeConnection?.id;
  return (
    <RouteViewGroup layout={Layout}>
      <Suspense fallback={null}>
        <RouteView route={globals.routes.home} view={HomePage} />
        <RouteView route={globals.routes.user} view={UserPage} />
        <RouteView
          key={`user-analytics:${account ?? 'none'}:${globals.routes.userAnalytics.params?.userRef ?? ''}`}
          route={globals.routes.userAnalytics}
          view={UserAnalyticsPage}
        />
        <RouteView route={globals.routes.forgeRepository} view={HomePage} />
        <RouteView route={globals.routes.forgePullRequest} view={HomePage} />
        <RouteView
          key={account ?? 'none'}
          route={globals.routes.group}
          view={GroupPage}
        />
        <RouteView
          key={`repository:${account ?? 'none'}`}
          route={globals.routes.repository}
          view={RepositoryPage}
        />
      </Suspense>
    </RouteViewGroup>
  );
});
