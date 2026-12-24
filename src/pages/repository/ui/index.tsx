import { withViewModel } from 'mobx-view-model-solid';
import { createMemo, For, lazy, Match, Suspense, Switch } from 'solid-js';
import { LocalCopies } from '@/features/local-copies/ui';
import { t } from '@/shared/lib/i18n';
import { localCopiesApi } from '@/shared/lib/local-copies/platform';
import { BookOpen } from '@/shared/lib/solid/icons';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { CopyControl } from '@/widgets/request-review/ui/components/header/copy-control';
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
  const projectPath = () => model.project?.path_with_namespace ?? '';

  const localFiles = createMemo(() => {
    const id = localCopiesApi() && model.globals.query.data.localCopy;
    const connection = model.globals.stores.settings.activeConnection;
    const projectId = model.projectId;
    return typeof id === 'string' && connection && projectId !== null
      ? { id, connectionId: connection.id, projectId }
      : null;
  });
  const copyProjectLink = createMemo(
    () =>
      model.project?.web_url && (
        <For each={[model.project.web_url]}>
          {() => (
            <CopyControl
              value={model.project!.web_url}
              label={t('repository.copyProjectLink')}
              showLabel
            />
          )}
        </For>
      ),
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
          {localFiles() ? (
            <For each={[JSON.stringify(localFiles())]}>
              {() => <LocalFiles {...localFiles()!} />}
            </For>
          ) : (
            <FilesPage />
          )}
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
                <div class="min-w-0">
                  {!model.readme &&
                    !model.isReadmeLoading &&
                    copyProjectLink() && (
                      <div class="mb-3 flex justify-end">
                        {copyProjectLink()}
                      </div>
                    )}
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

                  {model.readme && (
                    <article class="glass-panel rounded-lg">
                      <OverviewCardHeader
                        title={model.readme.file_name}
                        icon={BookOpen}
                        action={copyProjectLink()}
                      />
                      <GitLabMarkdown
                        connection={
                          model.globals.stores.settings.activeConnection
                        }
                        projectPath={projectPath()}
                        projectId={model.project.id}
                        repositoryFile={{
                          ref: model.project.default_branch || 'HEAD',
                          filePath:
                            model.readme.file_path || model.readme.file_name,
                        }}
                        text={model.readme.content}
                        className="p-4 text-slate-800 text-sm leading-normal sm:p-5 dark:text-slate-300"
                      />
                    </article>
                  )}
                </div>
                <div class="grid min-w-0 gap-4">
                  {localCopiesApi() &&
                    model.globals.stores.settings.activeConnection && (
                      <For
                        each={[
                          `${model.globals.stores.settings.activeConnection.id}:${model.project.id}`,
                        ]}
                      >
                        {() => (
                          <LocalCopies
                            connection={
                              model.globals.stores.settings.activeConnection!
                            }
                            project={model.project!}
                          />
                        )}
                      </For>
                    )}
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
