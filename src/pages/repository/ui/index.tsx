import { BookOpen } from '@gravity-ui/icons';
import { RouteView, RouteViewGroup } from 'mobx-route/react';
import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { CopyControl } from '@/widgets/request-review/ui/components/header/copy-control';
import { RepositoryPageVM } from '../model/vm';
import { RecentActivity } from './components/overview/recent-activity';
import { AnalyticsPage } from './components/routes/analytics-page';
import { EnvironmentPage } from './components/routes/environments/environment-page';
import { EnvironmentsPage } from './components/routes/environments/environments-page';
import { ProjectResourcePage } from './components/routes/environments/project-resource-page';
import { FilesPage } from './components/routes/files-page';
import { IssuePage, IssuesPage } from './components/routes/issues-pages';
import { MergeRequestPage } from './components/routes/merge-request-page';
import { MergeRequestsPage } from './components/routes/merge-requests-page';
import { PipelinesPage } from './components/routes/pipelines-page';
import { TeamPage } from './components/routes/team-page';

export const RepositoryPage = withViewModel(RepositoryPageVM, ({ model }) => {
  const project = model.project;
  const connection = model.globals.stores.settings.activeConnection;
  const projectPath = project?.path_with_namespace ?? '';

  return (
    <RouteViewGroup suspense fallback={null}>
      <RouteView route={model.globals.routes.files} view={FilesPage} />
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
      <RouteView route={model.globals.routes.analytics} view={AnalyticsPage} />
      <section>
        {model.isLoading && !project && (
          <StatusMessage>{t('files.loadingRepository')}</StatusMessage>
        )}

        {model.errorMessage && !project && (
          <StatusMessage error>{model.errorMessage}</StatusMessage>
        )}

        {project && (
          <>
            <header className="mb-4 flex min-w-0 items-center justify-between gap-4 border-border-default border-b px-1 pb-4">
              <div className="flex min-w-0 items-center gap-4">
                <ProjectAvatar
                  className="size-9 shrink-0 rounded-md object-cover"
                  id={project.id}
                  avatarUrl={project.avatar_url}
                  name={project.name}
                />
                <div className="min-w-0">
                  <h2 className="break-words font-semibold text-2xl leading-tight tracking-tight">
                    {project.name}
                  </h2>
                  <p
                    className="mt-1 truncate text-fg-muted text-sm"
                    title={projectPath}
                  >
                    {projectPath}
                  </p>
                </div>
              </div>
              {project.web_url && (
                <CopyControl
                  key={project.web_url}
                  value={project.web_url}
                  label={t('repository.copyProjectLink')}
                  showLabel
                />
              )}
            </header>

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <div className="min-w-0">
                {model.isReadmeLoading && (
                  <StatusMessage>{t('repository.loadingReadme')}</StatusMessage>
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
                  <article className="glass-panel rounded-lg p-4 sm:p-5">
                    <h3 className="mb-4 flex items-center gap-2 border-[var(--glass-border)] border-b pb-3 font-medium text-fg-muted text-sm">
                      <BookOpen className="size-4" aria-hidden />
                      {model.readme.file_name}
                    </h3>
                    <GitLabMarkdown
                      connection={connection}
                      projectPath={projectPath}
                      projectId={project.id}
                      repositoryFile={{
                        ref: project.default_branch || 'HEAD',
                        filePath:
                          model.readme.file_path || model.readme.file_name,
                      }}
                      text={model.readme.content}
                      className="text-slate-800 text-sm leading-normal dark:text-slate-300"
                    />
                  </article>
                )}
              </div>
              <RecentActivity />
            </div>
          </>
        )}
      </section>
    </RouteViewGroup>
  );
});
