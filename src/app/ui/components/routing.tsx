import { Match, Show, Suspense, Switch } from 'solid-js';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { Layout } from '@/widgets/layout/ui';
import { GroupPage } from '../../routes/group-page';
import { HomePage } from '../../routes/home-page';
import { LocalRepositoriesPage } from '../../routes/local-repositories-page';
import { RepositoryPage } from '../../routes/repository-page';
import { UserAnalyticsPage } from '../../routes/user-analytics-page';
import { UserPage } from '../../routes/user-page';
export const Routing = (props: { globals: Workspace }) => {
  const localScope = () => {
    const connection = props.globals.stores.settings.activeConnection;
    return JSON.stringify([
      connection?.id,
      connection?.gitlabUrl,
      connection?.credentialsRevision,
    ]);
  };
  return (
    <Layout>
      <Suspense fallback={null}>
        <Switch>
          <Match
            when={
              props.globals.routes.home.isOpened ||
              props.globals.routes.home.isOpening
            }
          >
            <HomePage />
          </Match>
          <Match
            when={
              props.globals.routes.localRepositories.isOpened ||
              props.globals.routes.localRepositories.isOpening
            }
          >
            <Show when={localScope()} keyed>
              <LocalRepositoriesPage />
            </Show>
          </Match>
          <Match
            when={
              props.globals.routes.user.isOpened ||
              props.globals.routes.user.isOpening
            }
          >
            <UserPage />
          </Match>
          <Match
            when={
              props.globals.routes.userAnalytics.isOpened ||
              props.globals.routes.userAnalytics.isOpening
            }
          >
            <Show
              when={`user-analytics:${props.globals.stores.settings.activeConnection?.id ?? 'none'}:${props.globals.routes.userAnalytics.params?.userRef ?? ''}`}
              keyed
            >
              <UserAnalyticsPage />
            </Show>
          </Match>
          <Match
            when={
              props.globals.routes.forgeRepository.isOpened ||
              props.globals.routes.forgeRepository.isOpening
            }
          >
            <HomePage />
          </Match>
          <Match
            when={
              props.globals.routes.forgePullRequest.isOpened ||
              props.globals.routes.forgePullRequest.isOpening
            }
          >
            <HomePage />
          </Match>
          <Match
            when={
              props.globals.routes.group.isOpened ||
              props.globals.routes.group.isOpening
            }
          >
            <Show
              when={
                props.globals.stores.settings.activeConnection?.id ?? 'none'
              }
              keyed
            >
              <GroupPage />
            </Show>
          </Match>
          <Match
            when={
              props.globals.routes.repository.isOpened ||
              props.globals.routes.repository.isOpening
            }
          >
            <Show
              when={`repository:${props.globals.stores.settings.activeConnection?.id ?? 'none'}`}
              keyed
            >
              <RepositoryPage />
            </Show>
          </Match>
        </Switch>
      </Suspense>
    </Layout>
  );
};
