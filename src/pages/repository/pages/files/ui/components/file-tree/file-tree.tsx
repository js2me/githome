import { cn } from '@/shared/lib/cn';
import type { ChangeFileStatus } from '@/shared/lib/file-tree/build-changes-tree';
import { t } from '@/shared/lib/i18n';
import { Card } from '@/shared/ui/card/ui';
import type { RepositoryTreeModel } from '../../../model/repository-tree';
import { TreeNode } from './tree-node';
import './file-tree.css';

const emptyStatuses = new Map<string, ChangeFileStatus>();
export const FileTree = (props: {
  treeModel: RepositoryTreeModel;
  fileStatuses?: ReadonlyMap<string, ChangeFileStatus>;
  onSelectFile: (path: string) => void;
}) => {
  return (
    <Card
      as="aside"
      rootRef={props.treeModel.attachPanel}
      className="repository-files-tree w-full shrink-0 self-start"
      title={t('common.files')}
    >
      <nav class="min-h-0 flex-1 p-1 lg:overflow-auto lg:overscroll-y-contain">
        {props.treeModel.isRootLoading && (
          <p class="px-2 py-2 text-slate-500 text-sm">
            {t('files.loadingFiles')}
          </p>
        )}

        {props.treeModel.rootStatus && !props.treeModel.isRootLoading && (
          <p
            class={cn(
              'px-2 py-2 text-sm',
              props.treeModel.rootStatus.error
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-fg-muted',
            )}
          >
            {props.treeModel.rootStatus.message}
          </p>
        )}

        {!props.treeModel.isRootLoading &&
          !props.treeModel.rootStatus &&
          props.treeModel.rootItems.length === 0 && (
            <p class="px-2 py-2 text-slate-500 text-sm">
              {t('files.noFilesFound')}
            </p>
          )}

        {props.treeModel.rootItems.map((item) => (
          <TreeNode
            item={item}
            depth={0}
            treeModel={props.treeModel}
            fileStatuses={props.fileStatuses ?? emptyStatuses}
            onSelectFile={props.onSelectFile}
          />
        ))}
      </nav>
    </Card>
  );
};
