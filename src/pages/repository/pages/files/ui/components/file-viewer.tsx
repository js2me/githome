import { ArrowLeft } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { FilesPageVM } from '../../model/vm';
import { FileActions } from './file-actions';
import { FileFind } from './file-find';
import { SourceReview } from './source-review/source-review';
import { SourceThreads } from './source-review/source-threads';

export const FileViewer = observer(({ model }: { model: FilesPageVM }) => {
  if (!model.selectedFilePath) {
    return (
      <div className="glass-panel flex min-h-[320px] flex-1 items-center justify-center rounded-xl border-dashed p-6 text-fg-muted text-sm">
        {t('files.selectAFileOnTheLeftTo')}
      </div>
    );
  }

  const threads = model.mrComments?.threads;
  const forceSource =
    model.mrComments?.enabled ||
    model.linkedLineRange ||
    Boolean(threads?.byLine.size);
  const showSource = forceSource || model.showMarkdownSource;

  return (
    <article className="glass-panel flex min-h-[320px] min-w-0 flex-1 flex-col overflow-clip rounded-xl">
      <header className="sticky top-[var(--workbench-header-height)] z-10 flex flex-wrap items-center gap-x-1 border-slate-200 border-b bg-slate-50 px-2 lg:justify-between lg:gap-2 lg:px-4 lg:py-3 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md focus-visible:-outline-offset-2 lg:hidden"
          aria-label={t('files.backToFiles')}
          title={t('files.backToFiles')}
          ref={model.backToFilesButton}
          onClick={model.browseFiles}
        >
          <span
            className="glass-control grid size-8 place-items-center rounded-md"
            aria-hidden
          >
            <ArrowLeft className="size-4" />
          </span>
        </button>
        <h3
          className="min-w-0 flex-1 truncate font-semibold text-slate-700 text-sm dark:text-slate-300"
          title={model.selectedFilePath}
        >
          <span className="lg:hidden">{model.selectedFileName}</span>
          <span className="hidden lg:inline">{model.selectedFilePath}</span>
        </h3>
        <div className="ms-auto flex min-w-0 flex-wrap items-center gap-1 lg:gap-2">
          {!model.isImageFile && (
            <FileFind
              key={JSON.stringify([
                model.projectPath,
                model.ref,
                model.selectedFilePath,
              ])}
              content={model.getFileViewerContent}
              ready={!model.isFileContentLoading && model.fileContent !== null}
              target={model.treeModel.fileSearchTarget}
              isMarkdown={model.isMarkdownFile && !showSource}
              onOpen={model.searchModel.close}
            />
          )}
          <FileActions
            model={model}
            canToggleSource={model.isMarkdownFile && !forceSource}
          />
        </div>
      </header>

      <div
        className="min-h-0 flex-1 overflow-auto overscroll-x-contain bg-white px-1 py-3 lg:p-4 dark:bg-gray-900"
        ref={model.fileViewerContent}
      >
        {model.isFileContentLoading && (
          <StatusMessage>{t('files.loadingFile')}</StatusMessage>
        )}

        {model.fileContentErrorMessage && !model.isFileContentLoading && (
          <StatusMessage error>{model.fileContentErrorMessage}</StatusMessage>
        )}

        {model.fileContent &&
          !model.isFileContentLoading &&
          model.isMarkdownFile &&
          !showSource && (
            <GitLabMarkdown
              connection={model.connection}
              projectPath={model.projectPath}
              projectId={model.project?.id ?? 0}
              text={model.fileContent}
              className="text-slate-800 text-sm leading-normal dark:text-slate-300"
            />
          )}

        {model.imageUrl && !model.isFileContentLoading && model.isImageFile && (
          <div className="flex justify-center">
            <img
              src={model.imageUrl}
              alt={model.selectedFileName ?? t('files.imagePreview')}
              className="h-64 w-64 rounded-lg border border-slate-200 bg-slate-50 object-contain dark:border-slate-700 dark:bg-gray-950"
            />
          </div>
        )}

        {model.fileContent !== null &&
          !model.isFileContentLoading &&
          !model.isImageFile &&
          (!model.isMarkdownFile || showSource) && (
            <SourceReview model={model} />
          )}
      </div>
      {!model.isFileContentLoading && !!threads?.atFile.length && (
        <div className="px-4 pb-4">
          <SourceThreads model={model} threads={threads.atFile} />
        </div>
      )}
    </article>
  );
});
