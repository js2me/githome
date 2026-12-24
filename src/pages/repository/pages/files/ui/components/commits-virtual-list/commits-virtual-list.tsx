import { createVirtualizer } from '@tanstack/solid-virtual';
import { t } from '@/shared/lib/i18n';
import type { RepositoryCommit } from '@/shared/lib/repository-files/contracts';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import type { RepositoryCommitsModel } from '../../../model/repository-commits';
import { CommitRow } from './commit-row';

const COMMIT_ROW_HEIGHT = 56;
const CommitsVirtualList = (_props: {
  commitsModel: RepositoryCommitsModel;
  onSelect: (commit: RepositoryCommit) => void;
}) => {
  const parentRef = derived(() => _props.commitsModel.listContainer);
  const commits = derived(() => _props.commitsModel.commits);
  const virtualizer = createVirtualizer({
    get count() {
      return commits.value.length;
    },
    getScrollElement: () => parentRef.value.current,
    estimateSize: () => COMMIT_ROW_HEIGHT,
    overscan: 8,
    onChange: (list) =>
      _props.commitsModel.updateVisibleRange(
        list.getVirtualItems().at(-1)?.index,
      ),
  });
  const virtualItems = derived(() => virtualizer.getVirtualItems());
  return (
    <div
      ref={(element) => bindElement(element, () => parentRef.value)}
      class="max-h-64 overflow-y-auto"
      role="listbox"
    >
      <div
        class="relative w-full"
        style={{
          height: `${virtualizer.getTotalSize()}px`,
        }}
      >
        {virtualItems.value.map((virtualRow) => {
          const commit = commits.value[virtualRow.index];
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
                isSelected={_props.commitsModel.isCommitSelected(commit)}
                onSelect={() => _props.onSelect(commit)}
              />
            </div>
          );
        })}
      </div>

      {_props.commitsModel.isFetchingNextPage && (
        <p class="px-3 py-2 text-slate-500 text-sm">{t('files.loadingMore')}</p>
      )}
    </div>
  );
};

export { CommitsVirtualList };
