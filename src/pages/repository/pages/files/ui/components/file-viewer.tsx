import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { displayGitPath } from '@/shared/lib/repository-files/path/display';
import { bindElement } from '@/shared/lib/solid/dom';
import { ArrowLeft } from '@/shared/lib/solid/icons';
import { Card } from '@/shared/ui/card/ui';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { FilesPageVM } from '../../model/vm';
import { FileActions } from './file-actions';
import { FileFind } from './file-find';
import { FileLink } from './file-link';
import { StaticPreview } from './previews/preview';
import { LfsFile } from './source-review/lfs-file';
import { SourceReview } from './source-review/source-review';
import { SourceThreads } from './source-review/source-threads';
export const FileViewer = () => {
  const model = useViewModel(FilesPageVM);

  const forceSource = () =>
    model.mrComments?.enabled ||
    model.linkedLineRange ||
    Boolean(model.mrComments?.threads?.byLine.size);
  const showSource = () => forceSource() || model.showFileSource;
  const selection = () => {
    const lines = model.selectedLines;
    if (!lines) return;
    return lines.start === lines.end
      ? String(lines.start)
      : `${lines.start}–${lines.end}`;
  };

  return (
    <Show
      when={model.selectedFilePath}
      fallback={
        <div class="glass-panel flex min-h-[320px] flex-1 items-center justify-center rounded-xl border-dashed p-6 text-fg-muted text-sm">
          {t('files.selectAFileOnTheLeftTo')}
        </div>
      }
    >
      {(path) => (
        <Card
          as="article"
          className="min-h-[320px] flex-1"
          headerClassName="repository-file-header z-10 bg-canvas-overlay"
          title={
            <span
              class="block min-w-0 leading-4"
              title={displayGitPath(path())}
            >
              {model.selectedFileName && path() !== model.selectedFileName && (
                <span class="block overflow-hidden text-ellipsis whitespace-pre font-normal text-fg-muted text-xs leading-3.5">
                  {displayGitPath(
                    path().slice(0, -model.selectedFileName.length - 1),
                  )}
                </span>
              )}
              <span class="block overflow-hidden text-ellipsis whitespace-pre">
                {displayGitPath(model.selectedFileName ?? path())}
              </span>
            </span>
          }
          leading={
            <button
              type="button"
              class="glass-control grid size-8 shrink-0 place-items-center rounded-md lg:hidden [@media(pointer:coarse)]:size-11"
              aria-label={t('files.backToFiles')}
              title={t('files.backToFiles')}
              ref={(element) =>
                bindElement(element, () => model.backToFilesButton)
              }
              onClick={model.browseFiles}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </button>
          }
          actions={
            <>
              <Show
                when={model.fileUrl(
                  model.selectedLines?.start,
                  model.ref,
                  model.selectedLines?.end,
                )}
              >
                {(fileUrl) => (
                  <FileLink
                    url={fileUrl()}
                    clipboard={model.linkClipboard}
                    selection={selection()}
                    copySelection={
                      model.selectedLines && model.canCopyPermalink
                        ? () => void model.copyPermalink()
                        : undefined
                    }
                  />
                )}
              </Show>
              {!model.isImageFile && !model.lfsFile && (
                <Show
                  when={JSON.stringify([model.projectPath, model.ref, path()])}
                  keyed
                >
                  <FileFind
                    content={model.getFileViewerContent}
                    ready={
                      !model.isFileContentLoading && model.fileContent !== null
                    }
                    target={model.treeModel.fileSearchTarget}
                    isMarkdown={!!model.previewKind && !showSource()}
                  />
                </Show>
              )}
              <FileActions
                canToggleSource={
                  !!model.previewKind && !model.lfsFile && !forceSource()
                }
              />
            </>
          }
        >
          <div
            class="repository-file-content min-h-0 flex-1 overflow-auto overscroll-x-contain bg-white px-1 py-3 lg:p-4 dark:bg-gray-900"
            ref={(element) =>
              bindElement(element, () => model.fileViewerContent)
            }
          >
            {model.isFileContentLoading && (
              <StatusMessage>{t('files.loadingFile')}</StatusMessage>
            )}

            {model.fileContentStatus && !model.isFileContentLoading && (
              <StatusMessage error={model.fileContentStatus.error}>
                {model.fileContentStatus.message}
              </StatusMessage>
            )}

            <Show when={!model.isFileContentLoading && model.lfsFile}>
              {(pointer) => <LfsFile pointer={pointer()} />}
            </Show>

            {model.fileContent &&
              !model.lfsFile &&
              !model.isFileContentLoading &&
              model.isMarkdownFile &&
              !showSource() && (
                <GitLabMarkdown
                  connection={model.connection}
                  projectPath={model.projectPath}
                  projectId={model.project?.id ?? 0}
                  anchor={model.globals.query.data.anchor ?? undefined}
                  repositoryFile={{
                    ref: model.ref ?? 'HEAD',
                    filePath: path(),
                  }}
                  text={model.fileContent}
                  className="text-slate-800 text-sm leading-normal dark:text-slate-300"
                />
              )}

            <Show
              when={
                !model.isFileContentLoading &&
                model.fileContent !== null &&
                !model.lfsFile &&
                !showSource() &&
                model.previewKind !== 'markdown' &&
                model.previewKind
              }
              keyed
            >
              {(kind) => (
                <StaticPreview
                  kind={kind}
                  name={path()}
                  text={model.fileContent ?? ''}
                />
              )}
            </Show>
            {model.imageUrl &&
              !model.isFileContentLoading &&
              model.isImageFile && (
                <div class="flex justify-center">
                  <img
                    src={model.imageUrl}
                    alt={model.selectedFileName ?? t('files.imagePreview')}
                    class="h-64 w-64 rounded-lg border border-slate-200 bg-slate-50 object-contain dark:border-slate-700 dark:bg-gray-950"
                  />
                </div>
              )}

            {model.fileContent !== null &&
              !model.lfsFile &&
              !model.isFileContentLoading &&
              !model.isImageFile &&
              (!model.previewKind || showSource()) && <SourceReview />}
          </div>
          <Show
            when={
              !model.isFileContentLoading &&
              !!model.mrComments?.threads?.atFile.length &&
              model.mrComments.threads.atFile
            }
          >
            {(threads) => (
              <div class="px-4 pb-4">
                <SourceThreads threads={threads()} />
              </div>
            )}
          </Show>
        </Card>
      )}
    </Show>
  );
};
