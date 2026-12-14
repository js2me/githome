import { Magnifier } from '@gravity-ui/icons';
import { useVirtualizer } from '@tanstack/react-virtual';
import { withPropsViewModel } from 'mobx-view-model-react';
import type { CSSProperties } from 'react';
import { t } from '@/shared/lib/i18n';
import { ChangesFileTreeVM } from '../model/vm';
import 'overlayscrollbars/overlayscrollbars.css';
import './styles.css';
import { CategoryRow } from './components/nodes/category-row';
import { TreeNodeView } from './components/nodes/tree-node-view';

const FILE_ROW_HEIGHT = 26;

export const ChangesFileTree = withPropsViewModel(
  ChangesFileTreeVM,
  ({ model }) => {
    const {
      rows,
      nav,
      activeIndex,
      collapsedPaths,
      searchQuery,
      fileKeysWithDiscussions,
      getItemKey,
    } = model;
    const {
      changes,
      onSelectFile,
      headerAction,
      hiddenCategories,
      onToggleCategory,
    } = model.payload;
    const virtualizer = useVirtualizer<HTMLElement, HTMLDivElement>({
      count: rows.length,
      getScrollElement: () => nav.current,
      estimateSize: () => FILE_ROW_HEIGHT,
      getItemKey,
      paddingStart: 4,
      paddingEnd: 4,
      overscan: 8,
    });

    return (
      <aside
        className="changes-file-tree flex w-full min-w-0 flex-col overflow-hidden rounded-lg border border-[var(--file-tree-border)] bg-[var(--file-tree-bg)]"
        style={{ '--file-row-height': `${FILE_ROW_HEIGHT}px` } as CSSProperties}
      >
        <div className="changes-file-tree__header">
          <span>{t('common.files')}</span>
          {!model.payload.hideCount && (
            <span className="changes-file-tree__count">{changes.length}</span>
          )}
          {headerAction}
        </div>

        {changes.length > 0 && (
          <>
            <label className="changes-file-tree__search">
              <Magnifier width={16} height={16} />
              <input
                className="changes-file-tree__search-input"
                placeholder={t('review.searchEGVue')}
                type="search"
                value={searchQuery}
                onChange={(event) => model.search(event.target.value)}
              />
            </label>

            <div className="changes-file-tree__scroll">
              <nav
                ref={model.getNavRef(virtualizer)}
                className="changes-file-tree__nav"
                aria-label={t('common.files')}
                tabIndex={0}
              >
                <div
                  className="changes-file-tree__items relative"
                  style={{ height: virtualizer.getTotalSize() }}
                >
                  {virtualizer.getVirtualItems().map((item) => {
                    const { node, guides, key } = rows[item.index];
                    const category =
                      node.type === 'folder' ? node.category : undefined;
                    return (
                      <div
                        key={item.key}
                        className="absolute inset-x-0 top-0"
                        style={{ transform: `translateY(${item.start}px)` }}
                      >
                        {category && node.type === 'folder' ? (
                          <CategoryRow
                            category={category}
                            count={node.fileCount}
                            expanded={!collapsedPaths.has(key)}
                            hidden={hiddenCategories?.has(category) ?? false}
                            onToggleExpanded={() => model.toggleFolder(key)}
                            onToggleVisibility={() =>
                              onToggleCategory(category)
                            }
                          />
                        ) : (
                          <TreeNodeView
                            node={node}
                            rowKey={key}
                            guides={guides}
                            expanded={!collapsedPaths.has(key)}
                            isActive={item.index === activeIndex}
                            hasDiscussions={
                              node.type === 'file' &&
                              fileKeysWithDiscussions.has(node.id)
                            }
                            onToggleFolder={model.toggleFolder}
                            onSelectFile={onSelectFile}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </nav>
            </div>
          </>
        )}
      </aside>
    );
  },
);
