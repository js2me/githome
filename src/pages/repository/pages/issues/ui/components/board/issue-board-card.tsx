import type { GitLabProjectLabelDC } from '@/shared/api/gitlab';
import type { GitLabIssue } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import {
  ArrowRightArrowLeft,
  Calendar,
  Comment,
  Flag,
  Lock,
} from '@/shared/lib/solid/icons';
import type { IssueScope } from '../../../model/issue-scope';
import { type IssueLane, progressLabel } from '../../../model/list/issue-board';
import type { IssueListVM } from '../../../model/list/issue-list';
import { IssuePerson } from './issue-person';
export const IssueBoardCard = function IssueBoardCard(_props: {
  issue: GitLabIssue;
  scope: IssueScope;
  lane: IssueLane;
  board: IssueListVM;
  labels: ReadonlyMap<string, GitLabProjectLabelDC>;
}) {
  const canMove = derived(
    () => _props.issue.user?.can_edit !== false && !_props.board.move.pending,
  );
  return (
    <li
      class="issue-board-card"
      data-dragging={_props.board.dragging?.issue.id === _props.issue.id}
      draggable={canMove.value}
      onDragStart={(event) => {
        if (!canMove.value) return;
        if (!event.dataTransfer) return;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', `#${_props.issue.iid}`);
        _props.board.startDrag(_props.issue, _props.lane);
      }}
      onDragEnd={_props.board.endDrag}
    >
      <div class="flex min-w-0 items-center justify-between gap-2">
        <div class="flex items-center gap-2 font-mono text-fg-muted text-xs">
          #{_props.issue.iid}
          {_props.issue.confidential && (
            <span title={t('issues.confidential')}>
              <Lock
                className="size-3.5"
                aria-label={t('issues.confidential')}
              />
            </span>
          )}
        </div>
        <label class="issue-board-move" title={t('issues.board.move')}>
          <ArrowRightArrowLeft className="size-3.5" aria-hidden="true" />
          <select
            aria-label={t('issues.board.moveIssue', {
              iid: _props.issue.iid,
            })}
            value={_props.lane}
            disabled={!canMove.value}
            onChange={(event) =>
              _props.board.moveIssue(
                _props.issue,
                _props.lane,
                event.target.value as IssueLane,
              )
            }
          >
            {_props.board.lanes.map((option) => (
              <option value={option}>{t(`issues.board.${option}`)}</option>
            ))}
          </select>
        </label>
      </div>
      <a
        class="issue-board-title"
        draggable={false}
        href={_props.scope.workspace.routes.issue.createUrl({
          projectId: String(_props.scope.projectId),
          issueIid: String(_props.issue.iid),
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
          _props.scope.workspace.navigation.issues.open(
            _props.scope.projectId,
            _props.issue.iid,
            _props.issue.title,
          );
        }}
      >
        {_props.issue.title}
      </a>
      <div class="flex flex-wrap gap-1">
        {_props.issue.labels
          .filter((name) => name !== progressLabel)
          .map((name) => {
            const color = _props.labels.get(name)?.color;
            return (
              <span class="issue-tag">
                <span
                  class="issue-label-dot"
                  style={
                    color
                      ? {
                          'background-color': color,
                        }
                      : undefined
                  }
                />
                {name}
              </span>
            );
          })}
      </div>
      <div class="issue-board-card-meta">
        {_props.issue.milestone && (
          <span title={_props.issue.milestone.title}>
            <Flag className="size-3.5" aria-hidden="true" />
            {_props.issue.milestone.title}
          </span>
        )}
        {_props.issue.due_date && (
          <span>
            <Calendar className="size-3.5" aria-hidden="true" />
            {_props.issue.due_date}
          </span>
        )}
        <span
          title={t('review.comments2', {
            v1: _props.issue.user_notes_count,
          })}
        >
          <Comment className="size-3.5" aria-hidden="true" />
          {_props.issue.user_notes_count}
        </span>
      </div>
      <div class="issue-board-people">
        <div>
          <span>{t('issues.author')}</span>
          <IssuePerson
            user={_props.issue.author}
            connection={_props.scope.connection}
          />
        </div>
        <div>
          <span>{t('review.assignees')}</span>
          {_props.issue.assignees.length ? (
            _props.issue.assignees.map((user) => (
              <IssuePerson user={user} connection={_props.scope.connection} />
            ))
          ) : (
            <span class="text-fg-muted">—</span>
          )}
        </div>
      </div>
    </li>
  );
};
