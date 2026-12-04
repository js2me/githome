import { observer } from 'mobx-react-lite';
import type { ChangeFileStatus } from '@/shared/lib/file-tree/build-changes-tree';
import { t } from '@/shared/lib/i18n';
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
      <aside
        ref={treeModel.attachPanel}
        className="glass-panel repository-files-tree flex w-full min-w-0 shrink-0 flex-col self-start overflow-hidden rounded-xl"
      >
        <div className="shrink-0 border-slate-200 border-b px-3 py-2.5 font-semibold text-slate-700 text-sm dark:border-slate-800 dark:text-slate-300">
          {t('common.files')}
        </div>

        <nav className="min-h-0 flex-1 p-1 lg:overflow-auto lg:overscroll-y-contain">
          {treeModel.isRootLoading && (
            <p className="px-2 py-2 text-slate-500 text-sm">
              {t('files.loadingFiles')}
            </p>
          )}

          {treeModel.rootErrorMessage && !treeModel.isRootLoading && (
            <p className="px-2 py-2 text-rose-600 text-sm dark:text-rose-400">
              {treeModel.rootErrorMessage}
            </p>
          )}

          {!treeModel.isRootLoading &&
            !treeModel.rootErrorMessage &&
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
      </aside>
    );
  },
);
