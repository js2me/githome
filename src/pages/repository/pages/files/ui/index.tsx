import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ArrowLeft } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { FilesPageVM } from '../model/vm';
import { BranchPicker } from './components/branch-picker';
import { CommitPicker } from './components/commit-picker';
import { FileTree } from './components/file-tree/file-tree';
import { FileViewer } from './components/file-viewer';
import './files-page.css';
export const FilesPage = withPropsViewModel(FilesPageVM, ({ model }) => {
  return (
    <section
      class="repository-files"
      ref={(element) => bindElement(element, () => model.filesSection)}
      aria-label={t('common.files')}
      data-reading={Boolean(model.selectedFilePath && !model.isBrowsingFiles)}
    >
      <div class="repository-files-toolbar mb-4 flex flex-wrap items-center gap-3">
        {model.mergeRequestHref && (
          <Link
            className="glass-control inline-flex h-8 items-center gap-2 rounded-lg px-2.5 font-semibold text-xs"
            href={model.mergeRequestHref}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('files.backToMergeRequest')}
          </Link>
        )}
        <BranchPicker model={model} />
        <CommitPicker model={model} />
      </div>

      {model.ref ? (
        <div class="flex min-w-0 flex-col gap-4 lg:flex-row">
          <FileTree
            treeModel={model.treeModel}
            fileStatuses={model.mrComments?.fileStatuses}
            onSelectFile={model.openFile}
          />
          <div class="repository-files-viewer flex min-w-0 flex-1 flex-col">
            <FileViewer model={model} />
          </div>
        </div>
      ) : (
        <StatusMessage error={model.repositoryStatus?.error}>
          {model.repositoryStatus?.message ??
            (model.project || model.projectPath
              ? t('files.loadingBranch')
              : t('files.loadingRepository'))}
        </StatusMessage>
      )}
    </section>
  );
});
