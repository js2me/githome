import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
import { updateIssue } from '@/shared/api/gitlab/endpoints/issues/issues';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { getLocale, t } from '@/shared/lib/i18n';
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
export const IssueDetail = withPropsViewModel(IssueDetailVM, (props) => {
  const model = props.model;

  const projectPath = () =>
    props.scope.workspace.stores.repository.project?.id ===
    props.scope.projectId
      ? props.scope.workspace.stores.repository.project.path_with_namespace
      : undefined;
  const webUrl = createMemo(
    () => model.resource.data && parseWebUrl(model.resource.data.web_url)?.href,
  );
  const canEdit = () => model.resource.data?.user?.can_edit !== false;
  return (
    <section class="w-full min-w-0 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button
          class="glass-control issue-button"
          type="button"
          onClick={() =>
            props.scope.workspace.navigation.issues.openList(
              props.scope.projectId,
            )
          }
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
          <Show when={webUrl()}>
            {(url) => (
              <CopyButton
                className="glass-control issue-button"
                value={url()}
              />
            )}
          </Show>
        </div>
      </div>
      {model.resource.loading && !model.resource.data && (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      )}
      <IssueError error={model.resource.error} retry={model.resource.reload} />
      {model.resource.data && (
        <>
          <header class="glass-panel issue-card space-y-2">
            <div class="flex flex-wrap items-center gap-2 text-fg-muted text-sm">
              <span>
                {projectPath()
                  ? `${projectPath()}#${props.iid}`
                  : `#${props.iid}`}
              </span>
              <span class="issue-tag">
                {t(`issues.status.${model.resource.data.state}`)}
              </span>
              <span class="issue-tag">
                {t(`issues.type.${model.resource.data.issue_type ?? 'issue'}`)}
              </span>
              {model.resource.data.confidential && (
                <span class="issue-tag">
                  <Lock className="size-3" aria-hidden="true" />
                  {t('issues.confidential')}
                </span>
              )}
            </div>
            <h1 class="break-words font-semibold text-2xl leading-tight">
              {model.resource.data.title}
            </h1>
            <div class="flex flex-wrap items-center gap-2 text-fg-muted text-sm">
              <IssuePerson
                user={model.resource.data.author}
                connection={props.scope.connection}
                role={t('issues.author')}
              />
              <time dateTime={model.resource.data.created_at}>
                {new Date(model.resource.data.created_at).toLocaleString(
                  getLocale(),
                )}
              </time>
            </div>
            <IssueActions
              scope={props.scope}
              target={model.target}
              issue={model.resource.data}
              onEdit={() => model.setEditing(true)}
              editing={model.editing}
              reload={model.resource.reload}
            />
          </header>
          <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_clamp(18rem,22vw,24rem)]">
            <div class="min-w-0 space-y-4">
              {model.editing && canEdit() ? (
                <IssueForm
                  scope={props.scope}
                  issue={model.resource.data}
                  onSave={(fields) =>
                    updateIssue(props.scope.connection, model.target, fields)
                  }
                  onSaved={(updated) => {
                    props.scope.workspace.navigation.issues.updateTitle(
                      {
                        ...model.target,
                        connectionId: props.scope.connection.id,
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
                  {model.resource.data.description?.trim() ? (
                    <GitLabMarkdown
                      connection={props.scope.connection}
                      projectId={props.scope.projectId}
                      projectPath={projectPath() ?? ''}
                      text={model.resource.data.description}
                    />
                  ) : (
                    <p class="text-fg-muted text-sm">
                      {t('issues.noDescription')}
                    </p>
                  )}
                </article>
              )}
              <IssueActivity
                scope={props.scope}
                target={model.target}
                projectPath={projectPath()}
                viewerId={model.viewer.data?.id}
                reloadIssue={model.resource.reload}
              />
            </div>
            <IssueSidebar
              scope={props.scope}
              target={model.target}
              issue={model.resource.data}
              viewerId={model.viewer.data?.id}
              reload={model.resource.reload}
            />
          </div>
        </>
      )}
    </section>
  );
});
