import { withViewModel } from 'mobx-view-model-solid';
import { For, lazy, Match, Suspense, Switch } from 'solid-js';
import { LocalCopies } from '@/features/local-copies/ui';
import { t } from '@/shared/lib/i18n';
import { localCopiesApi } from '@/shared/lib/local-copies/platform';
import { derived } from '@/shared/lib/solid/dom';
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
  const project = derived(() => model.project);
  const connection = derived(
    () => model.globals.stores.settings.activeConnection,
  );
  const projectPath = derived(() => project.value?.path_with_namespace ?? '');
  const readme = derived(() => model.readme);
  const localCopy = derived(
    () => localCopiesApi() && model.globals.query.data.localCopy,
  );
  const localFiles = derived(() =>
    typeof localCopy.value === 'string' &&
    connection.value &&
    model.projectId !== null
      ? {
          id: localCopy.value,
          connectionId: connection.value.id,
          projectId: model.projectId,
        }
      : null,
  );
  const copyProjectLink = derived(
    () =>
      project.value?.web_url && (
        <For each={[project.value.web_url]}>
          {() => (
            <CopyControl
              value={project.value!.web_url}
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
          {localFiles.value ? (
            <For each={[JSON.stringify(localFiles.value)]}>
              {() => <LocalFiles {...localFiles.value!} />}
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
            {model.isLoading && !model.projectUnavailable && !project.value && (
              <StatusMessage>{t('files.loadingRepository')}</StatusMessage>
            )}

            {model.errorMessage && !project.value && (
              <StatusMessage error={!model.projectUnavailable}>
                {model.errorMessage}
              </StatusMessage>
            )}

            {project.value && (
              <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <div class="min-w-0">
                  {!readme.value &&
                    !model.isReadmeLoading &&
                    copyProjectLink.value && (
                      <div class="mb-3 flex justify-end">
                        {copyProjectLink.value}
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

                  {readme.value && (
                    <article class="glass-panel rounded-lg">
                      <OverviewCardHeader
                        title={readme.value.file_name}
                        icon={BookOpen}
                        action={copyProjectLink.value}
                      />
                      <GitLabMarkdown
                        connection={connection.value}
                        projectPath={projectPath.value}
                        projectId={project.value.id}
                        repositoryFile={{
                          ref: project.value.default_branch || 'HEAD',
                          filePath:
                            readme.value.file_path || readme.value.file_name,
                        }}
                        text={readme.value.content}
                        className="p-4 text-slate-800 text-sm leading-normal sm:p-5 dark:text-slate-300"
                      />
                    </article>
                  )}
                </div>
                <div class="grid min-w-0 gap-4">
                  {localCopiesApi() && connection.value && (
                    <For each={[`${connection.value.id}:${project.value.id}`]}>
                      {() => (
                        <LocalCopies
                          connection={connection.value!}
                          project={project.value!}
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
