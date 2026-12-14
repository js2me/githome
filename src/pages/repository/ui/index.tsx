import { BookOpen } from '@gravity-ui/icons';
import { RouteView, RouteViewGroup } from 'mobx-route/react';
import { withViewModel } from 'mobx-view-model-react';
import { lazy } from 'react';
import { LocalCopies } from '@/features/local-copies/ui';
import { t } from '@/shared/lib/i18n';
import { localCopiesApi } from '@/shared/lib/local-copies/platform';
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
  const project = model.project;
  const connection = model.globals.stores.settings.activeConnection;
  const projectPath = project?.path_with_namespace ?? '';
  const readme = model.readme;
  const localCopy = localCopiesApi() && model.globals.query.data.localCopy;
  const localFiles =
    typeof localCopy === 'string' && connection && model.projectId !== null
      ? {
          id: localCopy,
          connectionId: connection.id,
          projectId: model.projectId,
        }
      : null;
  const copyProjectLink = project?.web_url && (
    <CopyControl
      key={project.web_url}
      value={project.web_url}
      label={t('repository.copyProjectLink')}
      showLabel
    />
  );

  return (
    <RouteViewGroup suspense fallback={null}>
      <RouteView
        route={model.globals.routes.files}
        {...(localFiles
          ? {
              children: (
                <LocalFiles key={JSON.stringify(localFiles)} {...localFiles} />
              ),
            }
          : { view: FilesPage })}
      />
      <RouteView route={model.globals.routes.versions} view={VersionsPage} />
      <RouteView
        route={model.globals.routes.mergeRequests}
        view={MergeRequestsPage}
      />
      <RouteView
        route={model.globals.routes.mergeRequest}
        view={MergeRequestPage}
      />
      <RouteView route={model.globals.routes.issues} view={IssuesPage} />
      <RouteView route={model.globals.routes.issue} view={IssuePage} />
      <RouteView route={model.globals.routes.team} view={TeamPage} />
      <RouteView route={model.globals.routes.pipelines} view={PipelinesPage} />
      <RouteView
        route={model.globals.routes.environments}
        view={EnvironmentsPage}
      />
      <RouteView
        route={model.globals.routes.environment}
        view={EnvironmentPage}
      />
      <RouteView
        route={model.globals.routes.projectResource}
        view={ProjectResourcePage}
      />
      <RouteView
        route={model.globals.routes.projectSettings}
        view={ProjectSettingsPage}
      />
      <RouteView route={model.globals.routes.analytics} view={AnalyticsPage} />
      <section aria-label={t('workbench.overview')}>
        {model.isLoading && !model.projectUnavailable && !project && (
          <StatusMessage>{t('files.loadingRepository')}</StatusMessage>
        )}

        {model.errorMessage && !project && (
          <StatusMessage error={!model.projectUnavailable}>
            {model.errorMessage}
          </StatusMessage>
        )}

        {project && (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              {!readme && !model.isReadmeLoading && copyProjectLink && (
                <div className="mb-3 flex justify-end">{copyProjectLink}</div>
              )}
              {model.isReadmeLoading && (
                <StatusMessage>{t('repository.loadingReadme')}</StatusMessage>
              )}

              {model.readmeErrorMessage && !model.isReadmeLoading && (
                <StatusMessage error>{model.readmeErrorMessage}</StatusMessage>
              )}

              {model.showReadmeMissing && (
                <StatusMessage>{t('repository.readmeNotFound')}</StatusMessage>
              )}

              {readme && (
                <article className="glass-panel rounded-lg">
                  <OverviewCardHeader
                    title={readme.file_name}
                    icon={BookOpen}
                    action={copyProjectLink}
                  />
                  <GitLabMarkdown
                    connection={connection}
                    projectPath={projectPath}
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
            </div>
            <div className="grid min-w-0 gap-4">
              {localCopiesApi() && connection && (
                <LocalCopies
                  key={`${connection.id}:${project.id}`}
                  connection={connection}
                  project={project}
                />
              )}
              <RecentActivity />
            </div>
          </div>
        )}
      </section>
    </RouteViewGroup>
  );
});
