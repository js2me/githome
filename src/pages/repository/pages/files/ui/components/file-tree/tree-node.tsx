import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import type { ChangeFileStatus } from '@/shared/lib/file-tree/build-changes-tree';
import { FileStatusIcon } from '@/shared/ui/changes-file-tree/ui/components/nodes/file-status-icon';
import { FileTypeIcon } from '@/shared/ui/file-type-icon/ui';
import type { RepositoryTreeModel } from '../../../model/repository-tree';
import type { RepositoryEntry } from '../../../model/sources/contracts';

export const TreeNode = observer(
  ({
    item,
    depth,
    treeModel,
    fileStatuses,
  }: {
    item: RepositoryEntry;
    depth: number;
    treeModel: RepositoryTreeModel;
    fileStatuses: ReadonlyMap<string, ChangeFileStatus>;
  }) => {
    if (item.type === 'tree') {
      const isExpanded = treeModel.isFolderExpanded(item.path);
      const isLoading = treeModel.isFolderLoading(item.path);
      const children = isExpanded ? treeModel.getFolderItems(item.path) : [];
      const errorMessage = treeModel.getFolderError(item.path);

      return (
        <div>
          <button
            className={cn(
              'flex w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border-none bg-transparent px-2 py-1.5 text-left text-slate-700 text-sm transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
            style={{ paddingLeft: `${depth * 12 + 8}px` }}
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

          {errorMessage && isExpanded && (
            <p
              className="px-2 py-1 text-rose-600 text-xs dark:text-rose-400"
              style={{ paddingLeft: `${(depth + 1) * 12 + 8}px` }}
            >
              {errorMessage}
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
          'flex w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border-none px-2 py-1.5 text-left text-sm transition',
          isActive
            ? 'bg-brand-tint font-semibold text-brand-ink'
            : 'bg-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
        )}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        type="button"
        aria-current={isActive || undefined}
        onClick={() => treeModel.selectFile(item.path)}
      >
        <FileTypeIcon path={item.path} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">{item.name}</span>
        {status && <FileStatusIcon status={status} />}
      </button>
    );
  },
);
