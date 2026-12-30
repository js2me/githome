import { withViewModel } from 'mobx-view-model-solid';
import { mediaQuery } from 'mobx-web-api';
import {
  createMemo,
  createSignal,
  lazy,
  Match,
  Show,
  Suspense,
  Switch,
} from 'solid-js';
import { LocalCopies } from '@/features/local-copies/ui';
import { GitLabEmail } from '@/features/notifications/gitlab-email/ui';
import { BadgeSummary } from '@/features/resource-management/badges/summary/ui';
import { TopicSummary } from '@/features/resource-management/topics/summary/ui';
import { ResourceManagement } from '@/features/resource-management/ui';
import { ResourceState } from '@/features/resource-management/ui/components/resource-state';
import { t } from '@/shared/lib/i18n';
import { localCopiesApi } from '@/shared/lib/local-copies/platform';
import { BookOpen } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { RepositoryPageVM } from '../model/vm';
import { OverviewCardHeader } from './components/overview/card-header';
import { RecentActivity } from './components/overview/recent-activity';
import { AnalyticsPage } from './components/routes/analytics-page';
import { EnvironmentPage } from './components/routes/environments/environment-page';
import { EnvironmentsPage } from './components/routes/environments/environments-page';
import { ProjectResourcePage } from './components/routes/environments/project-resource-page';
import { FilesPage, LocalFiles } from './components/routes/files-page';
import { IssuePage, IssuesPage } from './components/routes/issues-pages';
import { MergeRequestPage } from './components/routes/merge-request-page';
import { MergeRequestsPage } from './components/routes/merge-requests-page';
import { PipelinesPage } from './components/routes/pipelines-page';
import { TeamPage } from './components/routes/team-page';
import { VersionsPage } from './components/routes/versions-page';

const ProjectSettingsPage = lazy(() =>
  import('../pages/settings/ui').then((module) => ({
    default: module.ProjectSettingsPage,
  })),
);
export const RepositoryPage = withViewModel(RepositoryPageVM, ({ model }) => {
  const [toolbar, setToolbar] = createSignal<HTMLDivElement>();
  const hasCopyTools = () =>
    !!(
      localCopiesApi() ||
      model.project?.ssh_url_to_repo ||
      model.project?.http_url_to_repo
    );
  const compactActions = () =>
    hasCopyTools() && mediaQuery.match('(width < 500px)');
  const localFiles = createMemo(
    () => {
      const id = localCopiesApi() && model.globals.query.data.localCopy;
      const connection = model.globals.stores.settings.activeConnection;
      const projectId = model.projectId;
      return typeof id === 'string' && connection && projectId !== null
        ? { id, connectionId: connection.id, projectId }
        : null;
    },
    null,
    {
      equals: (a, b) =>
        a?.id === b?.id &&
        a?.connectionId === b?.connectionId &&
        a?.projectId === b?.projectId,
    },
  );
  return (
    <Suspense>
      <Switch>
        <Match
          when={
            model.globals.routes.files.isOpened ||
            model.globals.routes.files.isOpening
          }
        >
          <Show when={localFiles()} keyed fallback={<FilesPage />}>
            {(files) => <LocalFiles {...files} />}
          </Show>
        </Match>
        <Match
          when={
            model.globals.routes.versions.isOpened ||
            model.globals.routes.versions.isOpening
          }
        >
          <VersionsPage />
        </Match>
        <Match
          when={
            model.globals.routes.mergeRequests.isOpened ||
            model.globals.routes.mergeRequests.isOpening
          }
        >
          <MergeRequestsPage />
        </Match>
        <Match
          when={
            model.globals.routes.mergeRequest.isOpened ||
            model.globals.routes.mergeRequest.isOpening
          }
        >
          <MergeRequestPage />
        </Match>
        <Match
          when={
            model.globals.routes.issues.isOpened ||
            model.globals.routes.issues.isOpening
          }
        >
          <IssuesPage />
        </Match>
        <Match
          when={
            model.globals.routes.issue.isOpened ||
            model.globals.routes.issue.isOpening
          }
        >
          <IssuePage />
        </Match>
        <Match
          when={
            model.globals.routes.team.isOpened ||
            model.globals.routes.team.isOpening
          }
        >
          <TeamPage />
        </Match>
        <Match
          when={
            model.globals.routes.pipelines.isOpened ||
            model.globals.routes.pipelines.isOpening
          }
        >
          <PipelinesPage />
        </Match>
        <Match
          when={
            model.globals.routes.environments.isOpened ||
            model.globals.routes.environments.isOpening
          }
        >
          <EnvironmentsPage />
        </Match>
        <Match
          when={
            model.globals.routes.environment.isOpened ||
            model.globals.routes.environment.isOpening
          }
        >
          <EnvironmentPage />
        </Match>
        <Match
          when={
            model.globals.routes.projectResource.isOpened ||
            model.globals.routes.projectResource.isOpening
          }
        >
          <ProjectResourcePage />
        </Match>
        <Match
          when={
            model.globals.routes.projectSettings.isOpened ||
            model.globals.routes.projectSettings.isOpening
          }
        >
          <ProjectSettingsPage />
        </Match>
        <Match
          when={
            model.globals.routes.analytics.isOpened ||
            model.globals.routes.analytics.isOpening
          }
        >
          <AnalyticsPage />
        </Match>
        <Match when={true}>
          <section aria-label={t('workbench.overview')}>
            {model.isLoading && !model.projectUnavailable && !model.project && (
              <StatusMessage>{t('files.loadingRepository')}</StatusMessage>
            )}

            {model.errorMessage && !model.project && (
              <StatusMessage error={!model.projectUnavailable}>
                {model.errorMessage}
              </StatusMessage>
            )}

            {model.project && (
              <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <header class="col-span-full flex min-w-0 flex-wrap items-start justify-between gap-3">
                  <div class="flex min-w-0 items-start gap-3">
                    <ProjectAvatar
                      id={model.project.id}
                      name={model.project.name}
                      avatarUrl={model.project.avatar_url}
                      connection={
                        model.globals.stores.settings.activeConnection
                      }
                      className="size-9 shrink-0 rounded-md object-cover"
                    />
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-2">
                        <h1 class="wrap-anywhere min-w-0 font-semibold text-[21px] leading-tight">
                          {model.project.name}
                        </h1>
                        <ResourceState resource={model.project} />
                      </div>
                      <p class="mt-1 break-all font-mono text-fg-muted text-xs">
                        {model.project.path_with_namespace}
                      </p>
                      {model.project.description && (
                        <p class="wrap-anywhere mt-2 line-clamp-3 whitespace-pre-wrap text-[13px] text-fg-muted">
                          {model.project.description}
                        </p>
                      )}
                      <TopicSummary topics={model.project?.topics} />
                      <Show when={model.project} keyed>
                        {(project) =>
                          !project.archived &&
                          !project.marked_for_deletion_at &&
                          !project.marked_for_deletion_on && (
                            <BadgeSummary
                              kind="projects"
                              id={project.id}
                              fullPath={project.path_with_namespace}
                            />
                          )
                        }
                      </Show>
                    </div>
                  </div>
                  <div
                    ref={setToolbar}
                    class="flex min-w-0 flex-wrap items-center gap-1 min-[400px]:gap-2"
                  >
                    {model.project.web_url && (
                      <CopyButton
                        className={
                          compactActions() ? 'gh-btn gh-btn-icon' : 'gh-btn'
                        }
                        iconOnly={compactActions()}
                        value={model.project.web_url}
                        label={t('common.copyLink')}
                        ariaLabel={t('repository.copyProjectLink')}
                      />
                    )}
                    <ResourceManagement
                      subject={{ kind: 'projects', id: model.project.id }}
                    />
                    <GitLabEmail resource={model.project} />
                  </div>
                </header>
                <div class="min-w-0 [&>[role=alert]]:mt-0 [&>[role=status]]:mt-0">
                  {model.isReadmeLoading && (
                    <StatusMessage>
                      {t('repository.loadingReadme')}
                    </StatusMessage>
                  )}

                  {model.readmeErrorMessage && !model.isReadmeLoading && (
                    <StatusMessage error>
                      {model.readmeErrorMessage}
                    </StatusMessage>
                  )}

                  {model.showReadmeMissing && (
                    <StatusMessage>
                      {t('repository.readmeNotFound')}
                    </StatusMessage>
                  )}

                  <Show when={model.project} keyed>
                    {(project) => (
                      <Show when={model.readme} keyed>
                        {(readme) => (
                          <article class="glass-panel rounded-lg">
                            <OverviewCardHeader
                              title={readme.file_name}
                              icon={BookOpen}
                            />
                            <GitLabMarkdown
                              connection={
                                model.globals.stores.settings.activeConnection
                              }
                              projectPath={project.path_with_namespace}
                              projectId={project.id}
                              repositoryFile={{
                                ref: project.default_branch || 'HEAD',
                                filePath: readme.file_path || readme.file_name,
                              }}
                              text={readme.content}
                              className="p-4 text-slate-800 text-sm leading-normal sm:p-5 dark:text-slate-300"
                            />
                          </article>
                        )}
                      </Show>
                    )}
                  </Show>
                </div>
                <div class="grid min-w-0 gap-4">
                  <Show when={toolbar()} keyed>
                    {(mount) => (
                      <Show when={model.project} keyed>
                        {(project) => (
                          <Show
                            when={
                              !!(
                                localCopiesApi() ||
                                project.ssh_url_to_repo ||
                                project.http_url_to_repo
                              ) &&
                              model.globals.stores.settings.activeConnection
                            }
                            keyed
                          >
                            {(connection) => (
                              <LocalCopies
                                connection={connection}
                                project={project}
                                toolbar={mount}
                              />
                            )}
                          </Show>
                        )}
                      </Show>
                    )}
                  </Show>
                  <RecentActivity />
                </div>
              </div>
            )}
          </section>
        </Match>
      </Switch>
    </Suspense>
  );
});
