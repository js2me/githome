import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ArrowLeft } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import { Select } from '@/shared/ui/select/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { FilesPageVM } from '../model/vm';
import { BranchPicker } from './components/branch-picker';
import { CommitPicker } from './components/commit-picker';
import { FileTree } from './components/file-tree/file-tree';
import { FileViewer } from './components/file-viewer';
import { RemoteDialog } from './components/remote/dialog';
import './files-page.css';
export const FilesPage = withPropsViewModel(FilesPageVM, ({ model }) => {
  const empty = () =>
    model.provider === 'gitlab' &&
    model.branchesQuery.data?.length === 0 &&
    !model.branchesStatus &&
    !model.ref;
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
        <BranchPicker />
        <CommitPicker />
        {model.connection && (
          <>
            <button
              type="button"
              class="glass-control min-h-8 rounded-lg px-3 py-1.5 font-semibold text-xs"
              onClick={() => model.operations.open('branches')}
            >
              {t('files.manage')}
            </button>
            {!!model.operations.queue?.actions.length && (
              <button
                type="button"
                class="glass-control min-h-8 rounded-lg px-3 py-1.5 font-semibold text-fg-link text-xs"
                onClick={() => model.operations.open('queue')}
              >
                {t('files.queue')} ({model.operations.queue?.actions.length})
              </button>
            )}
            <Select
              menuLabel={t('files.new')}
              options={[
                ...(model.ref ? ['newBranch' as const] : []),
                ...(model.operations.canWrite || empty()
                  ? (['create', 'upload', 'directory'] as const)
                  : []),
              ].map((mode) => ({
                id: mode,
                label: t(`files.${mode}`),
                onSelect: () => model.operations.open(mode),
              }))}
              disabled={!model.ref && !empty()}
            />
          </>
        )}
      </div>

      <RemoteDialog />
      {model.ref ? (
        <div class="flex min-w-0 flex-col gap-4 lg:flex-row">
          <FileTree
            treeModel={model.treeModel}
            fileStatuses={model.mrComments?.fileStatuses}
            onSelectFile={model.openFile}
          />
          <div class="repository-files-viewer flex min-w-0 flex-1 flex-col">
            <FileViewer />
          </div>
        </div>
      ) : (
        <StatusMessage error={model.repositoryStatus?.error}>
          {empty()
            ? t('files.empty')
            : (model.repositoryStatus?.message ??
              (model.project || model.projectPath
                ? t('files.loadingBranch')
                : t('files.loadingRepository')))}
        </StatusMessage>
      )}
    </section>
  );
});
