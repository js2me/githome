import { useViewModel, withPropsViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  CircleCheck,
  CircleExclamation,
  CirclePlay,
} from '@/shared/lib/solid/icons';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { IssueBoardLaneVM } from '../../../model/list/issue-board-lane';
import { IssueListVM } from '../../../model/list/issue-list';
import { IssueError } from '../issue-error';
import { IssueBoardCard } from './issue-board-card';

const laneIcons = {
  open: CircleExclamation,
  progress: CirclePlay,
  closed: CircleCheck,
};
export const IssueBoardLane = withPropsViewModel(IssueBoardLaneVM, (props) => {
  const model = props.model;
  const board = useViewModel(IssueListVM);
  const Icon = laneIcons[props.lane];
  const validDrop = () =>
    board.dragging != null &&
    board.dragging.lane !== props.lane &&
    !board.move.pending;
  return (
    <section
      aria-label={t(`issues.board.${props.lane}`)}
      class="issue-board-lane"
      data-lane={props.lane}
      data-drop={validDrop() && board.dropLane === props.lane}
      onDragOver={(event) => {
        if (!validDrop()) return;
        event.preventDefault();
        if (!event.dataTransfer) return;
        event.dataTransfer.dropEffect = 'move';
        board.setDropLane(props.lane);
      }}
      onDragLeave={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(
            event.relatedTarget instanceof Node ? event.relatedTarget : null,
          )
        ) {
          if (board.dropLane === props.lane) board.setDropLane(null);
        }
      }}
      onDrop={(event) => {
        if (!validDrop() || !board.dragging) return;
        event.preventDefault();
        const { issue, lane: from } = board.dragging;
        board.endDrag();
        board.moveIssue(issue, from, props.lane);
      }}
    >
      <header class="issue-board-lane-heading">
        <Icon className="issue-board-lane-icon size-4" aria-hidden="true" />
        <h2 class="font-semibold text-sm">{t(`issues.board.${props.lane}`)}</h2>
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
        <For each={model.result.data?.issues}>
          {(issue) => (
            <IssueBoardCard
              issue={issue}
              scope={props.scope}
              lane={props.lane}
              labels={props.labels}
            />
          )}
        </For>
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
            <Show when={model.result.data.nextPage} keyed>
              <LoadMoreSentinel
                root={model.scrollRoot.current}
                disabled={
                  model.result.loading ||
                  model.result.error != null ||
                  !model.scrollRoot.current
                }
                onLoadMore={model.loadMore}
              />
            </Show>
          </li>
        )}
      </ul>
    </section>
  );
});
