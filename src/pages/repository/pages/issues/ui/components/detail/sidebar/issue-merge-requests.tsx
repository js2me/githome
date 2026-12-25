import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo } from 'solid-js';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { IssueMergeRequestsVM } from '../../../../model/detail/sidebar/issue-merge-requests';
import { IssueError } from '../../issue-error';
export const IssueMergeRequests = withPropsViewModel(
  IssueMergeRequestsVM,
  (props) => {
    const model = props.model;

    const closingIds = createMemo(
      () => new Set(model.closing.data?.map(({ id }) => id)),
    );
    const requests = createMemo(
      () =>
        new Map(
          [...(model.closing.data ?? []), ...(model.related.data ?? [])].map(
            (request) => [request.id, request],
          ),
        ),
    );
    return (
      <details class="glass-panel issue-card space-y-2 text-sm">
        <summary class="cursor-pointer font-semibold">
          {t('issues.mergeRequests')} · {requests().size}
        </summary>
        <IssueError error={model.related.error} retry={model.related.reload} />
        <IssueError error={model.closing.error} retry={model.closing.reload} />
        {model.related.loading || model.closing.loading ? (
          <p class="text-fg-muted">{t('common.loading')}</p>
        ) : null}
        <ul class="space-y-2">
          {[...requests().values()].map((request) => {
            const href = parseWebUrl(request.web_url)?.href;
            return (
              href && (
                <li>
                  {closingIds().has(request.id) && (
                    <p class="text-fg-muted text-xs">
                      {t('issues.closesIssue')}
                    </p>
                  )}
                  <a
                    class="break-words text-brand hover:underline"
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(event) => {
                      if (
                        request.project_id !== props.scope.projectId ||
                        props.scope.workspace.stores.repository.project?.id !==
                          props.scope.projectId ||
                        event.ctrlKey ||
                        event.metaKey ||
                        event.shiftKey ||
                        event.altKey
                      )
                        return;
                      event.preventDefault();
                      props.scope.workspace.navigation.mergeRequests.open(
                        props.scope.connection.id,
                        props.scope.workspace.stores.repository.project,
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
