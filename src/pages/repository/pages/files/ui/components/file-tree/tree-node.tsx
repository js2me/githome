import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import type { ChangeFileStatus } from '@/shared/lib/file-tree/build-changes-tree';
import { t } from '@/shared/lib/i18n';
import type { RepositoryEntry } from '@/shared/lib/repository-files/contracts';
import { displayGitPath } from '@/shared/lib/repository-files/path/display';
import { Lock } from '@/shared/lib/solid/icons';
import { FileStatusIcon } from '@/shared/ui/changes-file-tree/ui/components/nodes/file-status-icon';
import { FileTypeIcon } from '@/shared/ui/file-type-icon/ui';
import type { RepositoryTreeModel } from '../../../model/repository-tree';
import { FilesPageVM } from '../../../model/vm';

const indent = (depth: number) => ({
  'padding-inline-start': `min(${depth * 12 + 8}px, 35%)`,
});

export const TreeNode = (props: {
  item: RepositoryEntry;
  depth: number;
  treeModel: RepositoryTreeModel;
  fileStatuses: ReadonlyMap<string, ChangeFileStatus>;
  onSelectFile: (path: string) => void;
}) => {
  const model = useViewModel(FilesPageVM);
  const isExpanded = () => props.treeModel.isFolderExpanded(props.item.path);
  const isActive = () => props.treeModel.selectedFilePath === props.item.path;
  return (
    <Show
      when={props.item.type === 'tree'}
      fallback={
        <button
          class={cn(
            'flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border-none px-2 py-1.5 text-left text-sm transition lg:min-h-0',
            isActive()
              ? 'bg-brand-tint font-semibold text-brand-ink'
              : 'bg-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
          )}
          style={indent(props.depth)}
          type="button"
          aria-current={isActive() || undefined}
          onClick={() => props.onSelectFile(props.item.path)}
        >
          <FileTypeIcon path={props.item.path} className="shrink-0" />
          <span
            class="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-pre"
            title={displayGitPath(props.item.path)}
          >
            {displayGitPath(props.item.name)}
          </span>
          <Show when={props.fileStatuses.get(props.item.path)}>
            {(status) => <FileStatusIcon status={status()} />}
          </Show>
        </button>
      }
    >
      <div>
        <div class="group flex min-w-0 items-center">
          <button
            class={cn(
              'flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border-none bg-transparent px-2 py-1.5 text-left text-slate-700 text-sm transition hover:bg-slate-100 lg:min-h-0 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
            style={indent(props.depth)}
            type="button"
            aria-expanded={isExpanded()}
            onClick={() => void props.treeModel.toggleFolder(props.item.path)}
          >
            <FileTypeIcon
              path={props.item.path}
              folder
              expanded={isExpanded()}
              className="shrink-0"
            />
            <span
              class="min-w-0 overflow-hidden text-ellipsis whitespace-pre font-medium"
              title={displayGitPath(props.item.path)}
            >
              {displayGitPath(props.item.name)}
            </span>
            {props.treeModel.isFolderLoading(props.item.path) && (
              <span class="ml-auto shrink-0 text-slate-400 text-xs">...</span>
            )}
          </button>
          <Show
            when={model.connection && model.defaultBranch && model.projectPath}
          >
            <button
              type="button"
              class="gh-btn gh-btn-quiet gh-btn-sm gh-btn-icon shrink-0 text-fg-muted group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
              aria-label={t('files.folderLocks', {
                name: displayGitPath(props.item.path),
              })}
              title={t('files.locks')}
              data-directory-locks={props.item.path}
              onClick={() =>
                model.operations.open('locks', undefined, props.item.path)
              }
            >
              <Lock aria-hidden="true" />
            </button>
          </Show>
        </div>

        <Show
          when={
            isExpanded() && props.treeModel.getFolderStatus(props.item.path)
          }
        >
          {(status) => (
            <p
              class={cn(
                'px-2 py-1 text-xs',
                status().error
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-fg-muted',
              )}
              style={indent(props.depth + 1)}
            >
              {status().message}
            </p>
          )}
        </Show>

        {isExpanded() && (
          <For each={props.treeModel.getFolderItems(props.item.path)}>
            {(child) => (
              <TreeNode
                item={child}
                depth={props.depth + 1}
                treeModel={props.treeModel}
                fileStatuses={props.fileStatuses}
                onSelectFile={props.onSelectFile}
              />
            )}
          </For>
        )}
      </div>
    </Show>
  );
};
