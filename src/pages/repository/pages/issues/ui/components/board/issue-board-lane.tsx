import { withPropsViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  CircleCheck,
  CircleExclamation,
  CirclePlay,
} from '@/shared/lib/solid/icons';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { IssueBoardLaneVM } from '../../../model/list/issue-board-lane';
import { IssueError } from '../issue-error';
import { IssueBoardCard } from './issue-board-card';

const laneIcons = {
  open: CircleExclamation,
  progress: CirclePlay,
  closed: CircleCheck,
};
export const IssueBoardLane = withPropsViewModel(IssueBoardLaneVM, (_props) => {
  const model = _props.model;
  const Icon = laneIcons[_props.lane];
  const validDrop = () =>
    _props.board.dragging != null &&
    _props.board.dragging.lane !== _props.lane &&
    !_props.board.move.pending;
  return (
    <section
      aria-label={t(`issues.board.${_props.lane}`)}
      class="issue-board-lane"
      data-lane={_props.lane}
      data-drop={validDrop() && _props.board.dropLane === _props.lane}
      onDragOver={(event) => {
        if (!validDrop()) return;
        event.preventDefault();
        if (!event.dataTransfer) return;
        event.dataTransfer.dropEffect = 'move';
        _props.board.setDropLane(_props.lane);
      }}
      onDragLeave={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(
            event.relatedTarget instanceof Node ? event.relatedTarget : null,
          )
        ) {
          if (_props.board.dropLane === _props.lane)
            _props.board.setDropLane(null);
        }
      }}
      onDrop={(event) => {
        if (!validDrop() || !_props.board.dragging) return;
        event.preventDefault();
        const { issue, lane: from } = _props.board.dragging;
        _props.board.endDrag();
        _props.board.moveIssue(issue, from, _props.lane);
      }}
    >
      <header class="issue-board-lane-heading">
        <Icon className="issue-board-lane-icon size-4" aria-hidden="true" />
        <h2 class="font-semibold text-sm">
          {t(`issues.board.${_props.lane}`)}
        </h2>
        {model.result.data && (
          <span class="issue-board-count">
            {model.result.data.total ??
              `${model.result.data.issues.length}${model.result.data.nextPage ? '+' : ''}`}
          </span>
        )}
      </header>
      {model.result.loading && !model.result.data && (
        <p class="issue-board-empty" role="status">
          {t('common.loading')}
        </p>
      )}
      {!model.result.data && (
        <IssueError error={model.result.error} retry={model.result.reload} />
      )}
      {model.result.data?.issues.length === 0 && (
        <p class="issue-board-empty">{t('issues.empty')}</p>
      )}
      <ul
        ref={(element) => bindElement(element, () => model.scrollRoot)}
        class="issue-board-cards"
      >
        {model.result.data?.issues.map((issue) => (
          <For each={[issue.id]}>
            {() => (
              <IssueBoardCard
                issue={issue}
                scope={_props.scope}
                lane={_props.lane}
                board={_props.board}
                labels={_props.labels}
              />
            )}
          </For>
        ))}
        {model.result.data?.nextPage && (
          <li class="col-span-full">
            {model.result.loading && (
              <p role="status" class="issue-board-empty">
                {t('common.loading')}
              </p>
            )}
            <IssueError
              error={model.result.error}
              retry={model.result.reload}
            />
            <For each={[model.result.data.nextPage]}>
              {() => (
                <LoadMoreSentinel
                  root={model.scrollRoot.current}
                  disabled={
                    model.result.loading ||
                    model.result.error != null ||
                    !model.scrollRoot.current
                  }
                  onLoadMore={model.loadMore}
                />
              )}
            </For>
          </li>
        )}
      </ul>
    </section>
  );
});
