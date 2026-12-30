import { withPropsViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { ManageMergeRequest } from '@/features/manage-merge-request/ui';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  ArrowLeft,
  ArrowUpToLine,
  BranchesDown,
  ClockArrowRotateLeft,
  CodeFork,
  CodePullRequest,
  File,
  Folder,
  Layers,
  Plus,
} from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import { Select } from '@/shared/ui/select/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { FilesPageVM } from '../model/vm';
import { BranchPicker } from './components/branch-picker';
import { CommitPicker } from './components/commit-picker';
import { EmptyRepository } from './components/empty-repository';
import { FileTree } from './components/file-tree/file-tree';
import { FileViewer } from './components/file-viewer';
import { RemoteDialog } from './components/remote/dialog';
import './files-page.css';
export const FilesPage = withPropsViewModel(FilesPageVM, ({ model }) => {
  const empty = () =>
    model.provider === 'gitlab' &&
    model.project?.empty_repo !== false &&
    !!model.project &&
    model.branchesQuery.data?.length === 0 &&
    !model.branchesStatus &&
    !model.ref;
  const ops = model.operations;
  return (
    <section
      class="repository-files"
      ref={(element) => bindElement(element, () => model.filesSection)}
      aria-label={t('common.files')}
      data-reading={Boolean(model.selectedFilePath && !model.isBrowsingFiles)}
    >
      <div class="repository-files-toolbar mb-3 flex flex-wrap items-center gap-2">
        {model.mergeRequestHref && (
          <Link className="gh-btn gh-btn-quiet" href={model.mergeRequestHref}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('files.backToMergeRequest')}
          </Link>
        )}
        {!empty() && (
          <>
            <BranchPicker />
            <CommitPicker />
            <Show when={model.connection && model.ref}>
              <button
                class="gh-btn gh-btn-quiet repository-history-trigger"
                type="button"
                title={t('commits.history')}
                aria-label={t('commits.history')}
                onClick={() => ops.open('history', undefined, '')}
              >
                <ClockArrowRotateLeft aria-hidden="true" />
                <span>{t('commits.historyShort')}</span>
              </button>
            </Show>
            {model.connection && (
              <button
                class="gh-btn gh-btn-quiet repository-manage-branches"
                type="button"
                title={t('files.manage')}
                aria-label={t('files.manage')}
                onClick={() => ops.open('branches')}
              >
                <BranchesDown aria-hidden="true" />
                <span>{t('files.branches')}</span>
                {!!model.branchOptions.length && (
                  <span class="repository-count">
                    {model.branchOptions.length}
                  </span>
                )}
              </button>
            )}
          </>
        )}
        {model.connection && (
          <div class="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
            {!!ops.queue?.actions.length && (
              <button
                type="button"
                class="gh-btn repository-open-queue"
                onClick={() => ops.open('queue')}
                title={t('files.queue')}
                aria-label={`${t('files.queue')} (${ops.queue?.actions.length})`}
              >
                <Layers aria-hidden="true" />
                <span>{t('files.queue')}</span>
                <span class="repository-count">
                  {ops.queue?.actions.length}
                </span>
              </button>
            )}
            {ops.writableProject && !empty() && (
              <Select
                className="repository-create"
                triggerClassName="gh-btn gh-btn-primary"
                menuLabel={t('files.new')}
                menuIcon={<Plus />}
                options={[
                  ...(ops.canWrite
                    ? [
                        {
                          id: 'create',
                          icon: <File />,
                          label: t('files.create'),
                          onSelect: () => ops.open('create'),
                        },
                        {
                          id: 'directory',
                          icon: <Folder />,
                          label: t('files.directory'),
                          onSelect: () => ops.open('directory'),
                        },
                        {
                          id: 'upload',
                          icon: <ArrowUpToLine />,
                          label: t('files.upload'),
                          onSelect: () => ops.open('upload'),
                        },
                      ]
                    : []),
                  ...(model.ref
                    ? [
                        {
                          id: 'newBranch',
                          icon: <CodeFork />,
                          label: t('files.newBranch'),
                          separatorBefore: ops.canWrite,
                          onSelect: () => ops.open('newBranch'),
                        },
                      ]
                    : []),
                  ...(ops.currentRequestSource
                    ? [
                        {
                          id: 'newMergeRequest',
                          icon: <CodePullRequest />,
                          label: t('mrManage.create'),
                          onSelect: () =>
                            ops.composeRequest(ops.currentRequestSource),
                        },
                      ]
                    : []),
                ]}
                disabled={!model.ref}
              />
            )}
            {!!model.project && !ops.writableProject && !empty() && (
              <span class="gh-hint">{t('files.readOnly')}</span>
            )}
          </div>
        )}
      </div>

      <RemoteDialog />
      <Show when={model.connection && model.project && ops.requestSource} keyed>
        {(source) => (
          <ManageMergeRequest
            action="create"
            initialSourceBranch={source}
            connection={model.connection!}
            project={model.project!}
            onClose={() => ops.composeRequest(null)}
          />
        )}
      </Show>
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
      ) : empty() ? (
        <EmptyRepository />
      ) : (
        <StatusMessage
          error={model.repositoryStatus?.error || model.branchesStatus?.error}
        >
          {model.repositoryStatus?.message ??
            model.branchesStatus?.message ??
            (model.project && model.branchesQuery.data?.length === 0
              ? t('initial.noBranches')
              : model.project || model.projectPath
                ? t('files.loadingBranch')
                : t('files.loadingRepository'))}
        </StatusMessage>
      )}
    </section>
  );
});
