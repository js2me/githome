import { For, Match, Suspense, Switch } from 'solid-js';
import type { Workspace } from '@/features/workspace-navigation';
import { derived } from '@/shared/lib/solid/dom';
import { Layout } from '@/widgets/layout/ui';
import { GroupPage } from '../../routes/group-page';
import { HomePage } from '../../routes/home-page';
import { RepositoryPage } from '../../routes/repository-page';
import { UserAnalyticsPage } from '../../routes/user-analytics-page';
import { UserPage } from '../../routes/user-page';
export const Routing = (_props: { globals: Workspace }) => {
  const account = derived(
    () => _props.globals.stores.settings.activeConnection?.id,
  );
  return (
    <Layout>
      <Suspense fallback={null}>
        <Switch>
          <Match
            when={
              _props.globals.routes.home.isOpened ||
              _props.globals.routes.home.isOpening
            }
          >
            <HomePage />
          </Match>
          <Match
            when={
              _props.globals.routes.user.isOpened ||
              _props.globals.routes.user.isOpening
            }
          >
            <UserPage />
          </Match>
          <Match
            when={
              _props.globals.routes.userAnalytics.isOpened ||
              _props.globals.routes.userAnalytics.isOpening
            }
          >
            <For
              each={[
                `user-analytics:${account.value ?? 'none'}:${_props.globals.routes.userAnalytics.params?.userRef ?? ''}`,
              ]}
            >
              {() => <UserAnalyticsPage />}
            </For>
          </Match>
          <Match
            when={
              _props.globals.routes.forgeRepository.isOpened ||
              _props.globals.routes.forgeRepository.isOpening
            }
          >
            <HomePage />
          </Match>
          <Match
            when={
              _props.globals.routes.forgePullRequest.isOpened ||
              _props.globals.routes.forgePullRequest.isOpening
            }
          >
            <HomePage />
          </Match>
          <Match
            when={
              _props.globals.routes.group.isOpened ||
              _props.globals.routes.group.isOpening
            }
          >
            <For each={[account.value ?? 'none']}>{() => <GroupPage />}</For>
          </Match>
          <Match
            when={
              _props.globals.routes.repository.isOpened ||
              _props.globals.routes.repository.isOpening
            }
          >
            <For each={[`repository:${account.value ?? 'none'}`]}>
              {() => <RepositoryPage />}
            </For>
          </Match>
        </Switch>
      </Suspense>
    </Layout>
  );
};
