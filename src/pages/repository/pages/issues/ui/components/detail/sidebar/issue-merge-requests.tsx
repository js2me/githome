import { withPropsViewModel } from 'mobx-view-model-react';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { IssueMergeRequestsVM } from '../../../../model/detail/sidebar/issue-merge-requests';
import { IssueError } from '../../issue-error';

export const IssueMergeRequests = withPropsViewModel(
  IssueMergeRequestsVM,
  ({ model, scope }) => {
    const { related, closing } = model;
    const { connection, workspace, projectId } = scope;
    const project = workspace.stores.repository.project;
    const closingIds = new Set(closing.data?.map(({ id }) => id));
    const requests = new Map(
      [...(closing.data ?? []), ...(related.data ?? [])].map((request) => [
        request.id,
        request,
      ]),
    );

    return (
      <details className="glass-panel issue-card space-y-2 text-sm">
        <summary className="cursor-pointer font-semibold">
          {t('issues.mergeRequests')} · {requests.size}
        </summary>
        <IssueError error={related.error} retry={related.reload} />
        <IssueError error={closing.error} retry={closing.reload} />
        {related.loading || closing.loading ? (
          <p className="text-fg-muted">{t('common.loading')}</p>
        ) : null}
        <ul className="space-y-2">
          {[...requests.values()].map((request) => {
            const href = parseWebUrl(request.web_url)?.href;
            return (
              href && (
                <li key={request.id}>
                  {closingIds.has(request.id) && (
                    <p className="text-fg-muted text-xs">
                      {t('issues.closesIssue')}
                    </p>
                  )}
                  <a
                    className="break-words text-brand hover:underline"
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(event) => {
                      if (
                        request.project_id !== projectId ||
                        project?.id !== projectId ||
                        event.ctrlKey ||
                        event.metaKey ||
                        event.shiftKey ||
                        event.altKey
                      )
                        return;
                      event.preventDefault();
                      workspace.navigation.mergeRequests.open(
                        connection.id,
                        project,
                        request.iid,
                        request.title,
                      );
                    }}
                  >
                    !{request.iid} {request.title}
                  </a>
                </li>
              )
            );
          })}
        </ul>
      </details>
    );
  },
);
