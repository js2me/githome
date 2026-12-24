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
export const IssueSidebar = function IssueSidebar(_props: {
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
              {_props.issue.assignees.length
                ? _props.issue.assignees.map((user) => (
                    <IssuePerson
                      user={user}
                      connection={_props.scope.connection}
                    />
                  ))
                : t('issues.none')}
            </dd>
          </div>
          <div>
            <dt class="font-semibold">{t('issues.labels')}</dt>
            <dd class="mt-1 flex flex-wrap gap-1.5 text-fg-muted">
              {_props.issue.labels.length
                ? _props.issue.labels.map((label) => (
                    <span class="issue-tag break-all">{label}</span>
                  ))
                : t('issues.none')}
            </dd>
          </div>
          <div>
            <dt class="font-semibold">{t('issues.milestone')}</dt>
            <dd class="break-words text-fg-muted">
              {_props.issue.milestone?.title ?? t('issues.none')}
            </dd>
          </div>
          <div>
            <dt class="font-semibold">{t('issues.dueDate')}</dt>
            <dd class="text-fg-muted">
              {_props.issue.due_date ?? t('issues.none')}
            </dd>
          </div>
          {_props.issue.weight !== undefined && (
            <div>
              <dt class="font-semibold">{t('issues.weight')}</dt>
              <dd class="text-fg-muted">
                {_props.issue.weight ?? t('issues.none')}
              </dd>
            </div>
          )}
        </dl>
        {_props.issue.discussion_locked && (
          <p class="mt-3 text-fg-muted text-xs">
            {t('issues.discussionLocked')}
          </p>
        )}
      </section>
      <IssueReactions
        scope={_props.scope}
        target={_props.target}
        viewerId={_props.viewerId}
      />
      <IssueLinks scope={_props.scope} target={_props.target} />
      <IssueMergeRequests scope={_props.scope} target={_props.target} />
      {_props.issue.time_stats && (
        <IssueTimeTracking
          scope={_props.scope}
          target={_props.target}
          stats={_props.issue.time_stats}
          canEdit={_props.issue.user?.can_edit !== false}
          reload={_props.reload}
        />
      )}
    </aside>
  );
};
