import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import type { ChangeFileStatus } from '@/shared/lib/file-tree/build-changes-tree';
import { t } from '@/shared/lib/i18n';
import { Card } from '@/shared/ui/card/ui';
import type { RepositoryTreeModel } from '../../../model/repository-tree';
import { TreeNode } from './tree-node';
import './file-tree.css';

const emptyStatuses = new Map<string, ChangeFileStatus>();

export const FileTree = observer(
  ({
    treeModel,
    fileStatuses = emptyStatuses,
    onSelectFile,
  }: {
    treeModel: RepositoryTreeModel;
    fileStatuses?: ReadonlyMap<string, ChangeFileStatus>;
    onSelectFile: (path: string) => void;
  }) => {
    return (
      <Card
        as="aside"
        rootRef={treeModel.attachPanel}
        className="repository-files-tree w-full shrink-0 self-start"
        title={t('common.files')}
      >
        <nav className="min-h-0 flex-1 p-1 lg:overflow-auto lg:overscroll-y-contain">
          {treeModel.isRootLoading && (
            <p className="px-2 py-2 text-slate-500 text-sm">
              {t('files.loadingFiles')}
            </p>
          )}

          {treeModel.rootStatus && !treeModel.isRootLoading && (
            <p
              className={cn(
                'px-2 py-2 text-sm',
                treeModel.rootStatus.error
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-fg-muted',
              )}
            >
              {treeModel.rootStatus.message}
            </p>
          )}

          {!treeModel.isRootLoading &&
            !treeModel.rootStatus &&
            treeModel.rootItems.length === 0 && (
              <p className="px-2 py-2 text-slate-500 text-sm">
                {t('files.noFilesFound')}
              </p>
            )}

          {treeModel.rootItems.map((item) => (
            <TreeNode
              key={item.path}
              item={item}
              depth={0}
              treeModel={treeModel}
              fileStatuses={fileStatuses}
              onSelectFile={onSelectFile}
            />
          ))}
        </nav>
      </Card>
    );
  },
);
