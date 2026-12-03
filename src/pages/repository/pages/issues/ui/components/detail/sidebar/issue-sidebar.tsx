import { observer } from 'mobx-react-lite';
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

export const IssueSidebar = observer(function IssueSidebar({
  scope,
  target,
  issue,
  viewerId,
  reload,
}: {
  scope: IssueScope;
  target: IssueTarget;
  issue: GitLabIssue;
  viewerId?: number;
  reload: () => void;
}) {
  return (
    <aside className="min-w-0 space-y-3">
      <section className="glass-panel issue-card">
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="font-semibold">{t('review.assignees')}</dt>
            <dd className="mt-1 grid gap-1 text-fg-muted">
              {issue.assignees.length
                ? issue.assignees.map((user) => (
                    <IssuePerson
                      key={user.id}
                      user={user}
                      connection={scope.connection}
                    />
                  ))
                : t('issues.none')}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">{t('issues.labels')}</dt>
            <dd className="mt-1 flex flex-wrap gap-1.5 text-fg-muted">
              {issue.labels.length
                ? issue.labels.map((label) => (
                    <span className="issue-tag break-all" key={label}>
                      {label}
                    </span>
                  ))
                : t('issues.none')}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">{t('issues.milestone')}</dt>
            <dd className="break-words text-fg-muted">
              {issue.milestone?.title ?? t('issues.none')}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">{t('issues.dueDate')}</dt>
            <dd className="text-fg-muted">
              {issue.due_date ?? t('issues.none')}
            </dd>
          </div>
          {issue.weight !== undefined && (
            <div>
              <dt className="font-semibold">{t('issues.weight')}</dt>
              <dd className="text-fg-muted">
                {issue.weight ?? t('issues.none')}
              </dd>
            </div>
          )}
        </dl>
        {issue.discussion_locked && (
          <p className="mt-3 text-fg-muted text-xs">
            {t('issues.discussionLocked')}
          </p>
        )}
      </section>
      <IssueReactions scope={scope} target={target} viewerId={viewerId} />
      <IssueLinks scope={scope} target={target} />
      <IssueMergeRequests scope={scope} target={target} />
      {issue.time_stats && (
        <IssueTimeTracking
          scope={scope}
          target={target}
          stats={issue.time_stats}
          canEdit={issue.user?.can_edit !== false}
          reload={reload}
        />
      )}
    </aside>
  );
});
