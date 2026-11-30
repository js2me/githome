import { ArrowLeft, ArrowUpRightFromSquare, Lock } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { updateIssue } from '@/shared/api/gitlab/endpoints/issues/issues';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { getLocale, t } from '@/shared/lib/i18n';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/gitlab-markdown';
import { StatusMessage } from '@/shared/ui/status-message';
import { IssueDetailVM } from '../../model/detail/issue-detail';
import { IssuePerson } from '../board/issue-person';
import { IssueForm } from '../form/issue-form';
import { IssueError } from '../issue-error';
import { IssueActivity } from './activity/issue-activity';
import { IssueActions } from './issue-actions';
import { IssueSidebar } from './sidebar/issue-sidebar';

export const IssueDetail = withPropsViewModel(
  IssueDetailVM,
  ({ model, scope, iid }) => {
    const { target, resource, editing, setEditing, viewer } = model;
    const { connection, workspace, projectId } = scope;
    const issue = resource.data;
    const nav = workspace.navigation.issues;

    const project = workspace.stores.repository.project;
    const projectPath =
      project?.id === projectId ? project.path_with_namespace : undefined;
    const webUrl = issue && parseWebUrl(issue.web_url)?.href;
    const canEdit = issue?.user?.can_edit !== false;

    return (
      <section className="w-full min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            className="glass-control issue-button"
            type="button"
            onClick={() => nav.openList(projectId)}
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t('issues.title')}
          </button>
          <div className="flex gap-2">
            <button
              className="glass-control issue-button"
              type="button"
              onClick={resource.reload}
              disabled={resource.loading}
            >
              {t('issues.refresh')}
            </button>
            {webUrl && (
              <a
                className="glass-control issue-button"
                href={webUrl}
                target="_blank"
                rel="noreferrer"
              >
                <ArrowUpRightFromSquare className="size-4" aria-hidden />
                {t('common.openInGitLab')}
              </a>
            )}
          </div>
        </div>
        {resource.loading && !issue && (
          <StatusMessage>{t('common.loading')}</StatusMessage>
        )}
        <IssueError error={resource.error} retry={resource.reload} />
        {issue && (
          <>
            <header className="glass-panel issue-card space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-fg-muted text-sm">
                <span>{projectPath ? `${projectPath}#${iid}` : `#${iid}`}</span>
                <span className="issue-tag">
                  {t(`issues.status.${issue.state}`)}
                </span>
                <span className="issue-tag">
                  {t(`issues.type.${issue.issue_type ?? 'issue'}`)}
                </span>
                {issue.confidential && (
                  <span className="issue-tag">
                    <Lock className="size-3" aria-hidden />
                    {t('issues.confidential')}
                  </span>
                )}
              </div>
              <h1 className="break-words font-semibold text-2xl leading-tight">
                {issue.title}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-fg-muted text-sm">
                <IssuePerson
                  user={issue.author}
                  connection={connection}
                  role={t('issues.author')}
                />
                <time dateTime={issue.created_at}>
                  {new Date(issue.created_at).toLocaleString(getLocale())}
                </time>
              </div>
              <IssueActions
                scope={scope}
                target={target}
                issue={issue}
                onEdit={() => setEditing(true)}
                editing={editing}
                reload={resource.reload}
              />
            </header>
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_clamp(18rem,22vw,24rem)]">
              <div className="min-w-0 space-y-4">
                {editing && canEdit ? (
                  <IssueForm
                    scope={scope}
                    issue={issue}
                    onSave={(fields) => updateIssue(connection, target, fields)}
                    onSaved={(updated) => {
                      nav.updateTitle(
                        { ...target, connectionId: connection.id },
                        updated.title,
                      );
                      setEditing(false);
                      resource.reload();
                    }}
                    onCancel={() => setEditing(false)}
                  />
                ) : (
                  <article className="glass-panel issue-card space-y-3">
                    <h2 className="font-semibold">{t('review.description')}</h2>
                    {issue.description?.trim() ? (
                      <GitLabMarkdown
                        connection={connection}
                        projectId={projectId}
                        projectPath={projectPath ?? ''}
                        text={issue.description}
                      />
                    ) : (
                      <p className="text-fg-muted text-sm">
                        {t('issues.noDescription')}
                      </p>
                    )}
                  </article>
                )}
                <IssueActivity
                  scope={scope}
                  target={target}
                  projectPath={projectPath}
                  viewerId={viewer.data?.id}
                  reloadIssue={resource.reload}
                />
              </div>
              <IssueSidebar
                scope={scope}
                target={target}
                issue={issue}
                viewerId={viewer.data?.id}
                reload={resource.reload}
              />
            </div>
          </>
        )}
      </section>
    );
  },
);
