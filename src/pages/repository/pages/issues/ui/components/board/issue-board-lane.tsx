import { CircleCheck, CircleExclamation, CirclePlay } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { IssueBoardLaneVM } from '../../../model/list/issue-board-lane';
import { IssueError } from '../issue-error';
import { IssueBoardCard } from './issue-board-card';

const laneIcons = {
  open: CircleExclamation,
  progress: CirclePlay,
  closed: CircleCheck,
};

export const IssueBoardLane = withPropsViewModel(
  IssueBoardLaneVM,
  ({ model, scope, lane, board, labels }) => {
    const { result, loadMore, scrollRoot } = model;
    const { data, error, loading } = result;
    const Icon = laneIcons[lane];
    const validDrop = () =>
      board.dragging != null &&
      board.dragging.lane !== lane &&
      !board.move.pending;
    return (
      <section
        aria-label={t(`issues.board.${lane}`)}
        className="issue-board-lane"
        data-lane={lane}
        data-drop={validDrop() && board.dropLane === lane}
        onDragOver={(event) => {
          if (!validDrop()) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          board.setDropLane(lane);
        }}
        onDragLeave={(event) => {
          if (
            !(event.relatedTarget instanceof Node) ||
            !event.currentTarget.contains(event.relatedTarget)
          ) {
            if (board.dropLane === lane) board.setDropLane(null);
          }
        }}
        onDrop={(event) => {
          if (!validDrop() || !board.dragging) return;
          event.preventDefault();
          const { issue, lane: from } = board.dragging;
          board.endDrag();
          board.moveIssue(issue, from, lane);
        }}
      >
        <header className="issue-board-lane-heading">
          <Icon className="issue-board-lane-icon size-4" aria-hidden />
          <h2 className="font-semibold text-sm">{t(`issues.board.${lane}`)}</h2>
          {data && (
            <span className="issue-board-count">
              {data.total ?? `${data.issues.length}${data.nextPage ? '+' : ''}`}
            </span>
          )}
        </header>
        {loading && !data && (
          <p className="issue-board-empty" role="status">
            {t('common.loading')}
          </p>
        )}
        {!data && <IssueError error={error} retry={result.reload} />}
        {data?.issues.length === 0 && (
          <p className="issue-board-empty">{t('issues.empty')}</p>
        )}
        <ul ref={scrollRoot} className="issue-board-cards">
          {data?.issues.map((issue) => (
            <IssueBoardCard
              key={issue.id}
              issue={issue}
              scope={scope}
              lane={lane}
              board={board}
              labels={labels}
            />
          ))}
          {data?.nextPage && (
            <li className="col-span-full">
              {loading && (
                <p role="status" className="issue-board-empty">
                  {t('common.loading')}
                </p>
              )}
              <IssueError error={error} retry={result.reload} />
              <LoadMoreSentinel
                key={data.nextPage}
                root={scrollRoot.current}
                disabled={loading || error != null || !scrollRoot.current}
                onLoadMore={loadMore}
              />
            </li>
          )}
        </ul>
      </section>
    );
  },
);
