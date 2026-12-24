import { withPropsViewModel } from 'mobx-view-model-solid';
import { updateIssue } from '@/shared/api/gitlab/endpoints/issues/issues';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { getLocale, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ArrowLeft, Lock } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { IssueDetailVM } from '../../../model/detail/issue-detail';
import { IssuePerson } from '../board/issue-person';
import { IssueForm } from '../form/issue-form';
import { IssueError } from '../issue-error';
import { IssueActivity } from './activity/issue-activity';
import { IssueActions } from './issue-actions';
import { IssueSidebar } from './sidebar/issue-sidebar';
export const IssueDetail = withPropsViewModel(IssueDetailVM, (_props) => {
  const model = _props.model;
  const issue = derived(() => model.resource.data);
  const nav = derived(() => _props.scope.workspace.navigation.issues);
  const project = derived(
    () => _props.scope.workspace.stores.repository.project,
  );
  const projectPath = derived(() =>
    project.value?.id === _props.scope.projectId
      ? project.value.path_with_namespace
      : undefined,
  );
  const webUrl = derived(
    () => issue.value && parseWebUrl(issue.value.web_url)?.href,
  );
  const canEdit = derived(() => issue.value?.user?.can_edit !== false);
  return (
    <section class="w-full min-w-0 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button
          class="glass-control issue-button"
          type="button"
          onClick={() => nav.value.openList(_props.scope.projectId)}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t('issues.title')}
        </button>
        <div class="flex gap-2">
          <button
            class="glass-control issue-button"
            type="button"
            onClick={model.resource.reload}
            disabled={model.resource.loading}
          >
            {t('issues.refresh')}
          </button>
          {webUrl.value && (
            <CopyButton
              className="glass-control issue-button"
              value={webUrl.value}
            />
          )}
        </div>
      </div>
      {model.resource.loading && !issue.value && (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      )}
      <IssueError error={model.resource.error} retry={model.resource.reload} />
      {issue.value && (
        <>
          <header class="glass-panel issue-card space-y-2">
            <div class="flex flex-wrap items-center gap-2 text-fg-muted text-sm">
              <span>
                {projectPath.value
                  ? `${projectPath.value}#${_props.iid}`
                  : `#${_props.iid}`}
              </span>
              <span class="issue-tag">
                {t(`issues.status.${issue.value.state}`)}
              </span>
              <span class="issue-tag">
                {t(`issues.type.${issue.value.issue_type ?? 'issue'}`)}
              </span>
              {issue.value.confidential && (
                <span class="issue-tag">
                  <Lock className="size-3" aria-hidden="true" />
                  {t('issues.confidential')}
                </span>
              )}
            </div>
            <h1 class="break-words font-semibold text-2xl leading-tight">
              {issue.value.title}
            </h1>
            <div class="flex flex-wrap items-center gap-2 text-fg-muted text-sm">
              <IssuePerson
                user={issue.value.author}
                connection={_props.scope.connection}
                role={t('issues.author')}
              />
              <time dateTime={issue.value.created_at}>
                {new Date(issue.value.created_at).toLocaleString(getLocale())}
              </time>
            </div>
            <IssueActions
              scope={_props.scope}
              target={model.target}
              issue={issue.value}
              onEdit={() => model.setEditing(true)}
              editing={model.editing}
              reload={model.resource.reload}
            />
          </header>
          <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_clamp(18rem,22vw,24rem)]">
            <div class="min-w-0 space-y-4">
              {model.editing && canEdit.value ? (
                <IssueForm
                  scope={_props.scope}
                  issue={issue.value}
                  onSave={(fields) =>
                    updateIssue(_props.scope.connection, model.target, fields)
                  }
                  onSaved={(updated) => {
                    nav.value.updateTitle(
                      {
                        ...model.target,
                        connectionId: _props.scope.connection.id,
                      },
                      updated.title,
                    );
                    model.setEditing(false);
                    model.resource.reload();
                  }}
                  onCancel={() => model.setEditing(false)}
                />
              ) : (
                <article class="glass-panel issue-card space-y-3">
                  <h2 class="font-semibold">{t('review.description')}</h2>
                  {issue.value.description?.trim() ? (
                    <GitLabMarkdown
                      connection={_props.scope.connection}
                      projectId={_props.scope.projectId}
                      projectPath={projectPath.value ?? ''}
                      text={issue.value.description}
                    />
                  ) : (
                    <p class="text-fg-muted text-sm">
                      {t('issues.noDescription')}
                    </p>
                  )}
                </article>
              )}
              <IssueActivity
                scope={_props.scope}
                target={model.target}
                projectPath={projectPath.value}
                viewerId={model.viewer.data?.id}
                reloadIssue={model.resource.reload}
              />
            </div>
            <IssueSidebar
              scope={_props.scope}
              target={model.target}
              issue={issue.value}
              viewerId={model.viewer.data?.id}
              reload={model.resource.reload}
            />
          </div>
        </>
      )}
    </section>
  );
});
