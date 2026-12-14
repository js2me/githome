import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import type { ChangeFileStatus } from '@/shared/lib/file-tree/build-changes-tree';
import type { RepositoryEntry } from '@/shared/lib/repository-files/contracts';
import { FileStatusIcon } from '@/shared/ui/changes-file-tree/ui/components/nodes/file-status-icon';
import { FileTypeIcon } from '@/shared/ui/file-type-icon/ui';
import type { RepositoryTreeModel } from '../../../model/repository-tree';

export const TreeNode = observer(
  ({
    item,
    depth,
    treeModel,
    fileStatuses,
    onSelectFile,
  }: {
    item: RepositoryEntry;
    depth: number;
    treeModel: RepositoryTreeModel;
    fileStatuses: ReadonlyMap<string, ChangeFileStatus>;
    onSelectFile: (path: string) => void;
  }) => {
    const indent = { paddingInlineStart: `min(${depth * 12 + 8}px, 35%)` };
    if (item.type === 'tree') {
      const isExpanded = treeModel.isFolderExpanded(item.path);
      const isLoading = treeModel.isFolderLoading(item.path);
      const children = isExpanded ? treeModel.getFolderItems(item.path) : [];
      const status = treeModel.getFolderStatus(item.path);

      return (
        <div>
          <button
            className={cn(
              'flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border-none bg-transparent px-2 py-1.5 text-left text-slate-700 text-sm transition hover:bg-slate-100 lg:min-h-0 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
            style={indent}
            type="button"
            aria-expanded={isExpanded}
            onClick={() => void treeModel.toggleFolder(item.path)}
          >
            <FileTypeIcon
              path={item.path}
              folder
              expanded={isExpanded}
              className="shrink-0"
            />
            <span className="min-w-0 truncate font-medium">{item.name}</span>
            {isLoading && (
              <span className="ml-auto shrink-0 text-slate-400 text-xs">
                ...
              </span>
            )}
          </button>

          {status && isExpanded && (
            <p
              className={cn(
                'px-2 py-1 text-xs',
                status.error
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-fg-muted',
              )}
              style={{ paddingLeft: `${(depth + 1) * 12 + 8}px` }}
            >
              {status.message}
            </p>
          )}

          {isExpanded &&
            children.map((child) => (
              <TreeNode
                key={child.path}
                item={child}
                depth={depth + 1}
                treeModel={treeModel}
                fileStatuses={fileStatuses}
                onSelectFile={onSelectFile}
              />
            ))}
        </div>
      );
    }

    const status = fileStatuses.get(item.path);
    const isActive = treeModel.selectedFilePath === item.path;

    return (
      <button
        className={cn(
          'flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border-none px-2 py-1.5 text-left text-sm transition lg:min-h-0',
          isActive
            ? 'bg-brand-tint font-semibold text-brand-ink'
            : 'bg-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
        )}
        style={indent}
        type="button"
        aria-current={isActive || undefined}
        onClick={() => onSelectFile(item.path)}
      >
        <FileTypeIcon path={item.path} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">{item.name}</span>
        {status && <FileStatusIcon status={status} />}
      </button>
    );
  },
);
