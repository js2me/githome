import { ArrowLeft } from '@gravity-ui/icons';
import { Link } from 'mobx-route/react';
import { withPropsViewModel } from 'mobx-view-model-react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { FilesPageVM } from '../model/vm';
import { BranchPicker } from './components/branch-picker';
import { CommitPicker } from './components/commit-picker';
import { FileTree } from './components/file-tree/file-tree';
import { FileViewer } from './components/file-viewer';
import { FilesSearch } from './components/files-search';
import './files-page.css';

export const FilesPage = withPropsViewModel(FilesPageVM, ({ model }) => {
  const { mergeRequestHref } = model;

  return (
    <section
      className="repository-files"
      ref={model.filesSection}
      aria-label={t('common.files')}
      data-reading={Boolean(model.selectedFilePath && !model.isBrowsingFiles)}
    >
      <div
        className={cn(
          'repository-files-toolbar mb-4 flex flex-wrap items-center gap-3',
          model.searchModel.isPanelOpen &&
            'sticky top-[var(--workbench-header-height)] z-30 bg-canvas-default',
        )}
      >
        {mergeRequestHref && (
          <Link
            className="glass-control inline-flex h-8 items-center gap-2 rounded-lg px-2.5 font-semibold text-xs"
            href={mergeRequestHref}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('files.backToMergeRequest')}
          </Link>
        )}
        <BranchPicker model={model} />
        <CommitPicker model={model} />
        <FilesSearch model={model} />
      </div>

      {model.ref ? (
        <div className="flex min-w-0 flex-col gap-4 lg:flex-row">
          <FileTree
            treeModel={model.treeModel}
            fileStatuses={model.mrComments?.fileStatuses}
            onSelectFile={model.openFile}
          />
          <div className="repository-files-viewer flex min-w-0 flex-1 flex-col">
            <FileViewer model={model} />
          </div>
        </div>
      ) : (
        <StatusMessage error={Boolean(model.repositoryErrorMessage)}>
          {model.repositoryErrorMessage ??
            (model.project || model.projectPath
              ? t('files.loadingBranch')
              : t('files.loadingRepository'))}
        </StatusMessage>
      )}
    </section>
  );
});
