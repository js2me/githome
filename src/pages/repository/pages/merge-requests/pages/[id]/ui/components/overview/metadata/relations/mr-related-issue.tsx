import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import type { RelatedIssue } from '@/shared/api/gitlab/endpoints/merge-requests/relations/read';
import { t } from '@/shared/lib/i18n';
import { ArrowUpRightFromSquare, Lock } from '@/shared/lib/solid/icons';
import { MergeRequestDetailVM } from '../../../../../model/merge-request-detail';
import { issueHref } from '../../../../../model/metadata/relations/links';

export function MrRelatedIssue(props: {
  issue: RelatedIssue;
  closing: boolean;
  reference: string;
}) {
  const model = useViewModel(MergeRequestDetailVM);
  const { issue, closing, reference } = props;
  const scope = model.related.scope;
  if (!scope) return null;
  const local = issue.kind === 'gitlab';
  const href = () =>
    issueHref(issue, scope.connection, model.parentViewModel.jiraLinks);
  const open = (event: MouseEvent) => {
    if (
      !local ||
      event.button ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey
    )
      return;
    event.preventDefault();
    if (model.related.scope?.connection.id === scope.connection.id)
      model.parentViewModel.globals.navigation.issues.open(
        issue.projectId,
        issue.iid,
        issue.title,
        scope.connection.id,
      );
  };
  const closed = local && issue.state === 'closed';
  return (
    <li
      data-related-issue={issue.id}
      data-related-closing={closing || undefined}
    >
      <div class="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-fg-muted">
        <span class="font-mono">{reference}</span>
        {local && issue.confidential && (
          <span title={t('issues.confidential')}>
            <Lock className="size-3" aria-hidden="true" />
            <span class="sr-only">{t('issues.confidential')}</span>
          </span>
        )}
        {local && <span>{t(`issues.status.${issue.state}`)}</span>}
        {closing && (
          <span class="text-[var(--color-success-fg)]">
            {t(
              !closed && scope.mr.state === 'opened'
                ? 'mrRelated.onMerge'
                : 'mrRelated.closingRef',
            )}
          </span>
        )}
      </div>
      <Show when={href()} fallback={<span>{issue.title}</span>}>
        {(link) => (
          <a
            class="font-medium text-fg-link hover:underline"
            href={link()}
            onClick={open}
            target="_blank"
            rel="noopener noreferrer"
          >
            {issue.title}
            {!local && (
              <ArrowUpRightFromSquare
                className="ms-1 inline size-3"
                aria-hidden="true"
              />
            )}
          </a>
        )}
      </Show>
    </li>
  );
}
