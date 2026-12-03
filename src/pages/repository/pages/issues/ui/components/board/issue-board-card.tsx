import {
  ArrowRightArrowLeft,
  Calendar,
  Comment,
  Flag,
  Lock,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { GitLabProjectLabelDC } from '@/shared/api/gitlab';
import type { GitLabIssue } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import type { IssueScope } from '../../../model/issue-scope';
import { type IssueLane, progressLabel } from '../../../model/list/issue-board';
import type { IssueListVM } from '../../../model/list/issue-list';
import { IssuePerson } from './issue-person';

export const IssueBoardCard = observer(function IssueBoardCard({
  issue,
  scope,
  lane,
  board,
  labels,
}: {
  issue: GitLabIssue;
  scope: IssueScope;
  lane: IssueLane;
  board: IssueListVM;
  labels: ReadonlyMap<string, GitLabProjectLabelDC>;
}) {
  const canMove = issue.user?.can_edit !== false && !board.move.pending;
  return (
    <li
      className="issue-board-card"
      data-dragging={board.dragging?.issue.id === issue.id}
      draggable={canMove}
      onDragStart={(event) => {
        if (!canMove) return;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', `#${issue.iid}`);
        board.startDrag(issue, lane);
      }}
      onDragEnd={board.endDrag}
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono text-fg-muted text-xs">
          #{issue.iid}
          {issue.confidential && (
            <span title={t('issues.confidential')}>
              <Lock
                className="size-3.5"
                aria-label={t('issues.confidential')}
              />
            </span>
          )}
        </div>
        <label className="issue-board-move" title={t('issues.board.move')}>
          <ArrowRightArrowLeft className="size-3.5" aria-hidden />
          <select
            aria-label={t('issues.board.moveIssue', { iid: issue.iid })}
            value={lane}
            disabled={!canMove}
            onChange={(event) =>
              board.moveIssue(issue, lane, event.target.value as IssueLane)
            }
          >
            {board.lanes.map((option) => (
              <option key={option} value={option}>
                {t(`issues.board.${option}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <a
        className="issue-board-title"
        draggable={false}
        href={scope.workspace.routes.issue.createUrl({
          projectId: String(scope.projectId),
          issueIid: String(issue.iid),
        })}
        onClick={(event) => {
          if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          event.preventDefault();
          scope.workspace.navigation.issues.open(
            scope.projectId,
            issue.iid,
            issue.title,
          );
        }}
      >
        {issue.title}
      </a>
      <div className="flex flex-wrap gap-1">
        {issue.labels
          .filter((name) => name !== progressLabel)
          .map((name) => {
            const color = labels.get(name)?.color;
            return (
              <span key={name} className="issue-tag">
                <span
                  className="issue-label-dot"
                  style={color ? { backgroundColor: color } : undefined}
                />
                {name}
              </span>
            );
          })}
      </div>
      <div className="issue-board-card-meta">
        {issue.milestone && (
          <span title={issue.milestone.title}>
            <Flag className="size-3.5" aria-hidden />
            {issue.milestone.title}
          </span>
        )}
        {issue.due_date && (
          <span>
            <Calendar className="size-3.5" aria-hidden />
            {issue.due_date}
          </span>
        )}
        <span title={t('review.comments2', { v1: issue.user_notes_count })}>
          <Comment className="size-3.5" aria-hidden />
          {issue.user_notes_count}
        </span>
      </div>
      <div className="issue-board-people">
        <div>
          <span>{t('issues.author')}</span>
          <IssuePerson user={issue.author} connection={scope.connection} />
        </div>
        <div>
          <span>{t('review.assignees')}</span>
          {issue.assignees.length ? (
            issue.assignees.map((user) => (
              <IssuePerson
                key={user.id}
                user={user}
                connection={scope.connection}
              />
            ))
          ) : (
            <span className="text-fg-muted">—</span>
          )}
        </div>
      </div>
    </li>
  );
});
