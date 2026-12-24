import { cn } from '@/shared/lib/cn';
import type { ChangeFileStatus } from '@/shared/lib/file-tree/build-changes-tree';
import type { RepositoryEntry } from '@/shared/lib/repository-files/contracts';
import { derived } from '@/shared/lib/solid/dom';
import { FileStatusIcon } from '@/shared/ui/changes-file-tree/ui/components/nodes/file-status-icon';
import { FileTypeIcon } from '@/shared/ui/file-type-icon/ui';
import type { RepositoryTreeModel } from '../../../model/repository-tree';
export const TreeNode = (_props: {
  item: RepositoryEntry;
  depth: number;
  treeModel: RepositoryTreeModel;
  fileStatuses: ReadonlyMap<string, ChangeFileStatus>;
  onSelectFile: (path: string) => void;
}) => {
  const indent = derived(() => ({
    paddingInlineStart: `min(${_props.depth * 12 + 8}px, 35%)`,
  }));
  return (
    <>
      {(() => {
        if (_props.item.type === 'tree') {
          const isExpanded = _props.treeModel.isFolderExpanded(
            _props.item.path,
          );
          const isLoading = _props.treeModel.isFolderLoading(_props.item.path);
          const children = isExpanded
            ? _props.treeModel.getFolderItems(_props.item.path)
            : [];
          const status = _props.treeModel.getFolderStatus(_props.item.path);
          return (
            <div>
              <button
                class={cn(
                  'flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border-none bg-transparent px-2 py-1.5 text-left text-slate-700 text-sm transition hover:bg-slate-100 lg:min-h-0 dark:text-slate-300 dark:hover:bg-slate-800',
                )}
                style={indent.value}
                type="button"
                aria-expanded={isExpanded}
                onClick={() =>
                  void _props.treeModel.toggleFolder(_props.item.path)
                }
              >
                <FileTypeIcon
                  path={_props.item.path}
                  folder
                  expanded={isExpanded}
                  className="shrink-0"
                />
                <span class="min-w-0 truncate font-medium">
                  {_props.item.name}
                </span>
                {isLoading && (
                  <span class="ml-auto shrink-0 text-slate-400 text-xs">
                    ...
                  </span>
                )}
              </button>

              {status && isExpanded && (
                <p
                  class={cn(
                    'px-2 py-1 text-xs',
                    status.error
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-fg-muted',
                  )}
                  style={{
                    'padding-left': `${(_props.depth + 1) * 12 + 8}px`,
                  }}
                >
                  {status.message}
                </p>
              )}

              {isExpanded &&
                children.map((child) => (
                  <TreeNode
                    item={child}
                    depth={_props.depth + 1}
                    treeModel={_props.treeModel}
                    fileStatuses={_props.fileStatuses}
                    onSelectFile={_props.onSelectFile}
                  />
                ))}
            </div>
          );
        }
        const status = _props.fileStatuses.get(_props.item.path);
        const isActive = _props.treeModel.selectedFilePath === _props.item.path;
        return (
          <button
            class={cn(
              'flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border-none px-2 py-1.5 text-left text-sm transition lg:min-h-0',
              isActive
                ? 'bg-brand-tint font-semibold text-brand-ink'
                : 'bg-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
            style={indent.value}
            type="button"
            aria-current={isActive || undefined}
            onClick={() => _props.onSelectFile(_props.item.path)}
          >
            <FileTypeIcon path={_props.item.path} className="shrink-0" />
            <span class="min-w-0 flex-1 truncate">{_props.item.name}</span>
            {status && <FileStatusIcon status={status} />}
          </button>
        );
      })()}
    </>
  );
};
