import { mergeProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import type { ChangeFileStatus } from '@/shared/lib/file-tree/build-changes-tree';
import { t } from '@/shared/lib/i18n';
import { Card } from '@/shared/ui/card/ui';
import type { RepositoryTreeModel } from '../../../model/repository-tree';
import { TreeNode } from './tree-node';
import './file-tree.css';

const emptyStatuses = new Map<string, ChangeFileStatus>();
export const FileTree = (_props: {
  treeModel: RepositoryTreeModel;
  fileStatuses?: ReadonlyMap<string, ChangeFileStatus>;
  onSelectFile: (path: string) => void;
}) => {
  const _values = mergeProps(
    {
      fileStatuses: emptyStatuses,
    },
    _props,
  );
  return (
    <Card
      as="aside"
      rootRef={_values.treeModel.attachPanel}
      className="repository-files-tree w-full shrink-0 self-start"
      title={t('common.files')}
    >
      <nav class="min-h-0 flex-1 p-1 lg:overflow-auto lg:overscroll-y-contain">
        {_values.treeModel.isRootLoading && (
          <p class="px-2 py-2 text-slate-500 text-sm">
            {t('files.loadingFiles')}
          </p>
        )}

        {_values.treeModel.rootStatus && !_values.treeModel.isRootLoading && (
          <p
            class={cn(
              'px-2 py-2 text-sm',
              _values.treeModel.rootStatus.error
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-fg-muted',
            )}
          >
            {_values.treeModel.rootStatus.message}
          </p>
        )}

        {!_values.treeModel.isRootLoading &&
          !_values.treeModel.rootStatus &&
          _values.treeModel.rootItems.length === 0 && (
            <p class="px-2 py-2 text-slate-500 text-sm">
              {t('files.noFilesFound')}
            </p>
          )}

        {_values.treeModel.rootItems.map((item) => (
          <TreeNode
            item={item}
            depth={0}
            treeModel={_values.treeModel}
            fileStatuses={_values.fileStatuses}
            onSelectFile={_values.onSelectFile}
          />
        ))}
      </nav>
    </Card>
  );
};
