import { createVirtualizer } from '@tanstack/solid-virtual';
import { t } from '@/shared/lib/i18n';
import type { RepositoryCommit } from '@/shared/lib/repository-files/contracts';
import { bindElement } from '@/shared/lib/solid/dom';
import type { RepositoryCommitsModel } from '../../../model/repository-commits';
import { CommitRow } from './commit-row';

const COMMIT_ROW_HEIGHT = 56;
const CommitsVirtualList = (props: {
  commitsModel: RepositoryCommitsModel;
  onSelect: (commit: RepositoryCommit) => void;
}) => {
  const virtualizer = createVirtualizer({
    get count() {
      return props.commitsModel.commits.length;
    },
    getScrollElement: () => props.commitsModel.listContainer.current,
    estimateSize: () => COMMIT_ROW_HEIGHT,
    overscan: 8,
    onChange: (list) =>
      props.commitsModel.updateVisibleRange(
        list.getVirtualItems().at(-1)?.index,
      ),
  });

  return (
    <div
      ref={(element) =>
        bindElement(element, () => props.commitsModel.listContainer)
      }
      class="max-h-64 overflow-y-auto"
      role="listbox"
    >
      <div
        class="relative w-full"
        style={{
          height: `${virtualizer.getTotalSize()}px`,
        }}
      >
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const commit = props.commitsModel.commits[virtualRow.index];
          if (!commit) {
            return null;
          }
          return (
            <div
              class="absolute top-0 left-0 w-full"
              style={{
                transform: `translateY(${virtualRow.start}px)`,
              }}
            >
              <CommitRow
                commit={commit}
                isHead={virtualRow.index === 0}
                isSelected={props.commitsModel.isCommitSelected(commit)}
                onSelect={() => props.onSelect(commit)}
              />
            </div>
          );
        })}
      </div>

      {props.commitsModel.isFetchingNextPage && (
        <p class="px-3 py-2 text-slate-500 text-sm">{t('files.loadingMore')}</p>
      )}
    </div>
  );
};

export { CommitsVirtualList };
