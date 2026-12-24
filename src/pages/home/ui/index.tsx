import { withViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { AccountSwitcher } from '@/features/workspace-navigation/ui';
import { t } from '@/shared/lib/i18n';
import { ArrowRight, ChartColumn, LogoGitlab } from '@/shared/lib/solid/icons';
import { HomeDashboard } from '@/shared/ui/home-dashboard/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { HomePageVM } from '../model/vm';
import { ActivityHeatmap } from './components/activity-heatmap';
import { InboxCommand } from './components/inbox-command';
import { ProjectExplorer } from './components/project-explorer';
import { RecentRequests } from './components/recent-requests';
import { ReviewInbox } from './components/review-inbox';
import './page.css';
export const HomePage = withViewModel(
  HomePageVM,
  ({ model }) => {
    return (
      <>
        {(() => {
          if (!model.isConfigured) {
            return (
              <section class="home-welcome glass-panel mx-auto max-w-page rounded-lg">
                <div class="relative z-10 max-w-lg">
                  <LogoGitlab
                    className="mb-6 size-9 text-[var(--glass-accent)]"
                    aria-hidden="true"
                  />
                  <h1 class="font-semibold text-2xl tracking-tight sm:text-3xl">
                    {t('common.connectToGitlab')}
                  </h1>
                  <p class="mt-3 max-w-sm text-fg-muted text-sm leading-relaxed sm:text-base">
                    {t('home.enterTheServerAddressAndAnAccess')}
                  </p>
                  <button
                    type="button"
                    class="glass-primary mt-6 inline-flex items-center gap-3 rounded-md px-4 py-2.5 font-semibold text-sm"
                    onClick={model.parentViewModel.openAccountsSettings}
                  >
                    {t('home.setUpAConnection')}{' '}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </section>
            );
          }
          return (
            <HomeDashboard
              account={<AccountSwitcher showProfile />}
              activity={
                <div class="home-activity-actions">
                  <For each={[model.connectionId]}>
                    {() => (
                      <ActivityHeatmap
                        calendar={model.activity.data}
                        snapshot={model.activitySnapshot}
                        panel={model.activityPanel}
                        fetching={model.activity.isFetching}
                        eventHref={model.activityEventHref}
                        loading={model.activity.isLoading}
                      />
                    )}
                  </For>
                  {model.analyticsHref && (
                    <Link
                      href={model.analyticsHref}
                      className="glass-control home-analytics-link"
                    >
                      <ChartColumn
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                      {t('analytics.analytics')}
                    </Link>
                  )}
                </div>
              }
              command={<InboxCommand model={model.command} />}
              review={<ReviewInbox reviewInbox={model.reviewInbox} />}
              projects={<ProjectExplorer model={model} />}
              recent={<RecentRequests model={model} />}
            />
          );
        })()}
      </>
    );
  },
  {
    id: 'home',
  },
);
