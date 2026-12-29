import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { FilesPageVM } from '../../../model/vm';
import { Branches } from './branches';
import { QueuePreview } from './commit-queue';
import { Compare } from './compare';
import { FileForm } from './file-form';
import { History } from './history';

export const RemoteDialog = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const id = createUniqueId();
  return (
    <Show when={ops.mode} keyed>
      {(mode) => (
        <GlassDialog
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          className="max-h-[92dvh] w-[min(54rem,calc(100%-1.5rem))] overflow-auto p-5 text-sm"
          aria-labelledby={id}
          closeOnBackdrop={!ops.writing}
          onCancel={(event) => {
            event.preventDefault();
            ops.close();
          }}
          onClose={ops.close}
        >
          <header class="mb-4 flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h2 id={id} class="font-semibold text-lg">
                {t(`files.${mode}`)}
              </h2>
              <p class="wrap-anywhere font-mono text-fg-muted text-xs">
                {model.projectPath} · {model.ref}{' '}
                {mode !== 'queue' &&
                  mode !== 'protect' &&
                  mode !== 'unprotect' &&
                  mode !== 'branches' &&
                  mode !== 'newBranch' &&
                  mode !== 'compare' &&
                  mode !== 'removeBranch' &&
                  mode !== 'removeMerged' &&
                  mode !== 'archive' &&
                  model.selectedFilePath}
              </p>
            </div>
            <button
              type="button"
              class="glass-control rounded-md px-3 py-1"
              disabled={ops.writing}
              onClick={ops.close}
            >
              {t('common.close')}
            </button>
          </header>
          {mode === 'queue' ? (
            <QueuePreview />
          ) : mode === 'protect' ||
            mode === 'unprotect' ||
            mode === 'branches' ||
            mode === 'newBranch' ||
            mode === 'removeBranch' ||
            mode === 'removeMerged' ? (
            <Branches mode={mode} />
          ) : mode === 'compare' ? (
            <Compare />
          ) : mode === 'history' || mode === 'blame' ? (
            <History />
          ) : (
            mode !== 'archive' &&
            mode !== 'download' && <FileForm mode={mode} />
          )}
          {ops.busy && (
            <p role="status" class="mt-3">
              {t('common.loading')}
            </p>
          )}
          {ops.error != null && (
            <p
              role="alert"
              class="wrap-anywhere mt-3 text-rose-600 dark:text-rose-400"
            >
              {ops.error instanceof Error
                ? ops.error.message
                : t('common.couldNotCompleteTheAction')}
            </p>
          )}
        </GlassDialog>
      )}
    </Show>
  );
};
