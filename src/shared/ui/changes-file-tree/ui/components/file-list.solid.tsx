import { createVirtualizer } from '@tanstack/solid-virtual';
import {
  ActiveViewModelProvider,
  useCreateViewModel,
} from 'mobx-view-model-solid';
import { For, onCleanup, onMount, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { type ChangesFileTreePayload, ChangesFileTreeVM } from '../../model/vm';
import { FileSearch } from './file-search.solid';
import { CategoryRow } from './nodes/category-row.solid';
import { TreeNodeView } from './nodes/tree-node-view.solid';

export const FILE_ROW_HEIGHT = 26;

export function FileList(props: { payload: ChangesFileTreePayload }) {
  const model = useCreateViewModel(ChangesFileTreeVM, () => ({
    ...props.payload,
  }));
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
  // Each fixed-height slot can reuse its button and icons when filtering
  // replaces the visible paths. All actions read the slot's current item.
  onMount(() => {
    const bind = model.getNavRef(virtualizer);
    bind(nav);
    onCleanup(() => bind(null));
  });
  return (
    <>
      <ActiveViewModelProvider value={model}>
        <FileSearch />
      </ActiveViewModelProvider>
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
                  <Show when={model.rows[item.index]}>
                    {(row) => {
                      const folder = () => {
                        const entry = row().node;
                        return entry.type === 'folder' ? entry : undefined;
                      };
                      const expanded = () =>
                        !model.collapsedPaths.has(row().key);
                      const toggle = () => model.toggleFolder(row().key);
                      const hasDiscussions = () => {
                        const entry = row().node;
                        return (
                          entry.type === 'file' &&
                          model.fileKeysWithDiscussions.has(entry.id)
                        );
                      };
                      return (
                        <Show
                          when={folder()?.category}
                          keyed
                          fallback={
                            <TreeNodeView
                              node={row().node}
                              guides={row().guides}
                              expanded={expanded()}
                              isActive={item.index === model.activeIndex}
                              hasDiscussions={hasDiscussions()}
                              onToggleFolder={toggle}
                              onSelectFile={(id) =>
                                model.payload.onSelectFile(id)
                              }
                            />
                          }
                        >
                          {(group) => (
                            <CategoryRow
                              category={group}
                              count={folder()?.fileCount}
                              expanded={expanded()}
                              hidden={
                                model.payload.hiddenCategories?.has(group) ??
                                false
                              }
                              onToggleExpanded={toggle}
                              onToggleVisibility={() =>
                                model.payload.onToggleCategory(group)
                              }
                            />
                          )}
                        </Show>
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
