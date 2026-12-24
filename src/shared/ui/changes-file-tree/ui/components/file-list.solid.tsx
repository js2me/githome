/** @jsxImportSource solid-js */
import { createVirtualizer } from '@tanstack/solid-virtual';
import { useCreateViewModel } from 'mobx-view-model-solid';
import { For, onCleanup, onMount, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { type ChangesFileTreePayload, ChangesFileTreeVM } from '../../model/vm';
import { FileSearch } from './file-search.solid';
import { CategoryRow } from './nodes/category-row.solid';
import { TreeNodeView } from './nodes/tree-node-view.solid';

export const FILE_ROW_HEIGHT = 26;

export function FileList(props: { payload: ChangesFileTreePayload }) {
  const model = useCreateViewModel(ChangesFileTreeVM, () => props.payload);
  let nav!: HTMLElement;
  const virtualizer = createVirtualizer<HTMLElement, HTMLDivElement>({
    get count() {
      return model.rows.length;
    },
    getScrollElement: () => nav,
    estimateSize: () => FILE_ROW_HEIGHT,
    get getItemKey() {
      return model.getItemKey;
    },
    paddingStart: 4,
    paddingEnd: 4,
    overscan: 8,
  });
  onMount(() => {
    const bind = model.getNavRef(virtualizer);
    bind(nav);
    onCleanup(() => bind(null));
  });
  return (
    <>
      <FileSearch model={model} />
      <div class="changes-file-tree__scroll">
        <nav
          ref={nav}
          class="changes-file-tree__nav"
          aria-label={t('common.files')}
          tabIndex={0}
        >
          <div
            class="changes-file-tree__items relative"
            style={{ height: `${virtualizer.getTotalSize()}px` }}
          >
            <For each={virtualizer.getVirtualItems()}>
              {(item) => (
                <div
                  class="absolute inset-x-0 top-0"
                  style={{ transform: `translateY(${item.start}px)` }}
                >
                  <Show when={model.rows[item.index]} keyed>
                    {({ node, key, guides }) => {
                      if (node.type === 'folder' && node.category) {
                        const category = node.category;
                        return (
                          <CategoryRow
                            category={category}
                            count={node.fileCount}
                            expanded={!model.collapsedPaths.has(key)}
                            hidden={
                              model.payload.hiddenCategories?.has(category) ??
                              false
                            }
                            onToggleExpanded={() => model.toggleFolder(key)}
                            onToggleVisibility={() =>
                              model.payload.onToggleCategory(category)
                            }
                          />
                        );
                      }
                      return (
                        <TreeNodeView
                          node={node}
                          guides={guides}
                          expanded={!model.collapsedPaths.has(key)}
                          isActive={item.index === model.activeIndex}
                          hasDiscussions={
                            node.type === 'file' &&
                            model.fileKeysWithDiscussions.has(node.id)
                          }
                          onToggleFolder={() => model.toggleFolder(key)}
                          onSelectFile={(id) => model.payload.onSelectFile(id)}
                        />
                      );
                    }}
                  </Show>
                </div>
              )}
            </For>
          </div>
        </nav>
      </div>
    </>
  );
}
