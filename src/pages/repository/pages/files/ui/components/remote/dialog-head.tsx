import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { displayGitPath } from '@/shared/lib/repository-files/path/display';
import {
  ArrowLeft,
  CodeCommit,
  CodeFork,
  Xmark,
} from '@/shared/lib/solid/icons';
import { fileModes, type RemoteMode } from '../../../model/remote/operations';
import { FilesPageVM } from '../../../model/vm';
export const DialogHead = (props: { mode: RemoteMode; id: string }) => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const mode = props.mode;
  const file =
    mode === 'blame' ||
    mode === 'download' ||
    fileModes.some((action) => action === mode);
  const ref = () =>
    mode === 'compare' ||
    mode === 'branchDetails' ||
    mode === 'removeMerged' ||
    mode === 'locks' ||
    mode === 'history' ||
    mode === 'blame'
      ? null
      : (ops.target?.name ?? model.ref);
  const sha = () => (ops.target ? null : model.commitsModel.selectedCommitSha);
  const context = () =>
    mode === 'blame' && ops.blame
      ? displayGitPath(ops.blame.source.path)
      : mode === 'locks' && ops.lockTarget
        ? displayGitPath(ops.lockTarget.path)
        : mode === 'archive' && ops.archiveSource?.path
          ? displayGitPath(ops.archiveSource.path)
          : file
            ? displayGitPath(model.selectedFilePath ?? '')
            : model.projectPath;
  return (
    <header class="gh-dialog-head">
      <Show when={ops.browser && mode !== 'branches'}>
        <button
          type="button"
          class="gh-btn gh-btn-icon gh-btn-quiet"
          aria-label={t('files.branches')}
          title={t('files.branches')}
          onClick={() => ops.open('branches')}
          disabled={ops.writing}
        >
          <ArrowLeft aria-hidden="true" />
        </button>
      </Show>
      <div class="min-w-0 flex-1">
        <h2 id={props.id} class="gh-dialog-title">
          {mode === 'history' ? t('commits.history') : t(`files.${mode}`)}
          {mode === 'branches' && (
            <span class="repository-count ms-2">
              {model.branchOptions.length}
            </span>
          )}
        </h2>
        <p class="gh-hint mt-1 flex min-w-0 items-center gap-2">
          <span
            class="overflow-hidden text-ellipsis whitespace-pre"
            title={context() ?? undefined}
          >
            {context()}
          </span>
          <Show when={ref()}>
            <span
              class="inline-flex min-w-0 max-w-[50%] items-center gap-1 font-mono"
              title={ref() ?? undefined}
            >
              {sha() ? (
                <CodeCommit aria-hidden="true" className="size-3.5 shrink-0" />
              ) : (
                <CodeFork aria-hidden="true" className="size-3.5 shrink-0" />
              )}
              <span class="truncate">{sha()?.slice(0, 8) ?? ref()}</span>
            </span>
          </Show>
        </p>
      </div>
      <button
        type="button"
        class="gh-btn gh-btn-icon gh-btn-quiet"
        disabled={ops.writing}
        aria-label={t('common.close')}
        title={t('common.close')}
        onClick={ops.dismiss}
      >
        <Xmark aria-hidden="true" />
      </button>
    </header>
  );
};
