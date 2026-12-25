import type {
  GitLabIssue,
  IssueTarget,
} from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import type { IssueScope } from '../../../../model/issue-scope';
import { IssuePerson } from '../../board/issue-person';
import { IssueLinks } from './issue-links';
import { IssueMergeRequests } from './issue-merge-requests';
import { IssueReactions } from './issue-reactions';
import { IssueTimeTracking } from './issue-time-tracking';
export function IssueSidebar(props: {
  scope: IssueScope;
  target: IssueTarget;
  issue: GitLabIssue;
  viewerId?: number;
  reload: () => void;
}) {
  return (
    <aside class="min-w-0 space-y-3">
      <section class="glass-panel issue-card">
        <dl class="space-y-3 text-sm">
          <div>
            <dt class="font-semibold">{t('review.assignees')}</dt>
            <dd class="mt-1 grid gap-1 text-fg-muted">
              {props.issue.assignees.length
                ? props.issue.assignees.map((user) => (
                    <IssuePerson
                      user={user}
                      connection={props.scope.connection}
                    />
                  ))
                : t('issues.none')}
            </dd>
          </div>
          <div>
            <dt class="font-semibold">{t('issues.labels')}</dt>
            <dd class="mt-1 flex flex-wrap gap-1.5 text-fg-muted">
              {props.issue.labels.length
                ? props.issue.labels.map((label) => (
                    <span class="issue-tag break-all">{label}</span>
                  ))
                : t('issues.none')}
            </dd>
          </div>
          <div>
            <dt class="font-semibold">{t('issues.milestone')}</dt>
            <dd class="break-words text-fg-muted">
              {props.issue.milestone?.title ?? t('issues.none')}
            </dd>
          </div>
          <div>
            <dt class="font-semibold">{t('issues.dueDate')}</dt>
            <dd class="text-fg-muted">
              {props.issue.due_date ?? t('issues.none')}
            </dd>
          </div>
          {props.issue.weight !== undefined && (
            <div>
              <dt class="font-semibold">{t('issues.weight')}</dt>
              <dd class="text-fg-muted">
                {props.issue.weight ?? t('issues.none')}
              </dd>
            </div>
          )}
        </dl>
        {props.issue.discussion_locked && (
          <p class="mt-3 text-fg-muted text-xs">
            {t('issues.discussionLocked')}
          </p>
        )}
      </section>
      <IssueReactions
        scope={props.scope}
        target={props.target}
        viewerId={props.viewerId}
      />
      <IssueLinks scope={props.scope} target={props.target} />
      <IssueMergeRequests scope={props.scope} target={props.target} />
      {props.issue.time_stats && (
        <IssueTimeTracking
          scope={props.scope}
          target={props.target}
          stats={props.issue.time_stats}
          canEdit={props.issue.user?.can_edit !== false}
          reload={props.reload}
        />
      )}
    </aside>
  );
}
