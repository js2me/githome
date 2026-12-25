import { useViewModel } from 'mobx-view-model-solid';
import type { GitLabProjectLabelDC } from '@/shared/api/gitlab';
import type { GitLabIssue } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import {
  ArrowRightArrowLeft,
  Calendar,
  Comment,
  Flag,
  Lock,
} from '@/shared/lib/solid/icons';
import type { IssueScope } from '../../../model/issue-scope';
import { type IssueLane, progressLabel } from '../../../model/list/issue-board';
import { IssueListVM } from '../../../model/list/issue-list';
import { IssuePerson } from './issue-person';
export function IssueBoardCard(props: {
  issue: GitLabIssue;
  scope: IssueScope;
  lane: IssueLane;
  labels: ReadonlyMap<string, GitLabProjectLabelDC>;
}) {
  const board = useViewModel(IssueListVM);

  const canMove = () =>
    props.issue.user?.can_edit !== false && !board.move.pending;
  return (
    <li
      class="issue-board-card"
      data-dragging={board.dragging?.issue.id === props.issue.id}
      draggable={canMove()}
      onDragStart={(event) => {
        if (!canMove()) return;
        if (!event.dataTransfer) return;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', `#${props.issue.iid}`);
        board.startDrag(props.issue, props.lane);
      }}
      onDragEnd={board.endDrag}
    >
      <div class="flex min-w-0 items-center justify-between gap-2">
        <div class="flex items-center gap-2 font-mono text-fg-muted text-xs">
          #{props.issue.iid}
          {props.issue.confidential && (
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
              iid: props.issue.iid,
            })}
            value={props.lane}
            disabled={!canMove()}
            onChange={(event) =>
              board.moveIssue(
                props.issue,
                props.lane,
                event.target.value as IssueLane,
              )
            }
          >
            {board.lanes.map((option) => (
              <option value={option}>{t(`issues.board.${option}`)}</option>
            ))}
          </select>
        </label>
      </div>
      <a
        class="issue-board-title"
        draggable={false}
        href={props.scope.workspace.routes.issue.createUrl({
          projectId: String(props.scope.projectId),
          issueIid: String(props.issue.iid),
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
          props.scope.workspace.navigation.issues.open(
            props.scope.projectId,
            props.issue.iid,
            props.issue.title,
          );
        }}
      >
        {props.issue.title}
      </a>
      <div class="flex flex-wrap gap-1">
        {props.issue.labels
          .filter((name) => name !== progressLabel)
          .map((name) => {
            const color = props.labels.get(name)?.color;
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
        {props.issue.milestone && (
          <span title={props.issue.milestone.title}>
            <Flag className="size-3.5" aria-hidden="true" />
            {props.issue.milestone.title}
          </span>
        )}
        {props.issue.due_date && (
          <span>
            <Calendar className="size-3.5" aria-hidden="true" />
            {props.issue.due_date}
          </span>
        )}
        <span
          title={t('review.comments2', {
            v1: props.issue.user_notes_count,
          })}
        >
          <Comment className="size-3.5" aria-hidden="true" />
          {props.issue.user_notes_count}
        </span>
      </div>
      <div class="issue-board-people">
        <div>
          <span>{t('issues.author')}</span>
          <IssuePerson
            user={props.issue.author}
            connection={props.scope.connection}
          />
        </div>
        <div>
          <span>{t('review.assignees')}</span>
          {props.issue.assignees.length ? (
            props.issue.assignees.map((user) => (
              <IssuePerson user={user} connection={props.scope.connection} />
            ))
          ) : (
            <span class="text-fg-muted">—</span>
          )}
        </div>
      </div>
    </li>
  );
}
