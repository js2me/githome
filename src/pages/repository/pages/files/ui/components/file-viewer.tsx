import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ArrowLeft } from '@/shared/lib/solid/icons';
import { Card } from '@/shared/ui/card/ui';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { FilesPageVM } from '../../model/vm';
import { FileActions } from './file-actions';
import { FileFind } from './file-find';
import { FileLink } from './file-link';
import { SourceReview } from './source-review/source-review';
import { SourceThreads } from './source-review/source-threads';
export const FileViewer = ({ model }: { model: FilesPageVM }) => {
  return (
    <>
      {(() => {
        if (!model.selectedFilePath) {
          return (
            <div class="glass-panel flex min-h-[320px] flex-1 items-center justify-center rounded-xl border-dashed p-6 text-fg-muted text-sm">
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
        const fileUrl = model.fileUrl();
        return (
          <Card
            as="article"
            className="min-h-[320px] flex-1"
            headerClassName="repository-file-header z-10 bg-canvas-overlay"
            title={
              <span
                class="block min-w-0 leading-4"
                title={model.selectedFilePath}
              >
                {model.selectedFileName &&
                  model.selectedFilePath !== model.selectedFileName && (
                    <span class="block truncate font-normal text-fg-muted text-xs leading-3.5">
                      {model.selectedFilePath.slice(
                        0,
                        -model.selectedFileName.length - 1,
                      )}
                    </span>
                  )}
                <span class="block truncate">
                  {model.selectedFileName ?? model.selectedFilePath}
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
                {fileUrl && (
                  <FileLink url={fileUrl} clipboard={model.linkClipboard} />
                )}
                {!model.isImageFile && (
                  <For
                    each={[
                      JSON.stringify([
                        model.projectPath,
                        model.ref,
                        model.selectedFilePath,
                      ]),
                    ]}
                  >
                    {() => (
                      <FileFind
                        content={model.getFileViewerContent}
                        ready={
                          !model.isFileContentLoading &&
                          model.fileContent !== null
                        }
                        target={model.treeModel.fileSearchTarget}
                        isMarkdown={model.isMarkdownFile && !showSource}
                      />
                    )}
                  </For>
                )}
                <FileActions
                  model={model}
                  canToggleSource={model.isMarkdownFile && !forceSource}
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

              {model.fileContent &&
                !model.isFileContentLoading &&
                model.isMarkdownFile &&
                !showSource && (
                  <GitLabMarkdown
                    connection={model.connection}
                    projectPath={model.projectPath}
                    projectId={model.project?.id ?? 0}
                    anchor={model.globals.query.data.anchor ?? undefined}
                    repositoryFile={{
                      ref: model.ref ?? 'HEAD',
                      filePath: model.selectedFilePath,
                    }}
                    text={model.fileContent}
                    className="text-slate-800 text-sm leading-normal dark:text-slate-300"
                  />
                )}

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
                !model.isFileContentLoading &&
                !model.isImageFile &&
                (!model.isMarkdownFile || showSource) && (
                  <SourceReview model={model} />
                )}
            </div>
            {!model.isFileContentLoading && !!threads?.atFile.length && (
              <div class="px-4 pb-4">
                <SourceThreads model={model} threads={threads.atFile} />
              </div>
            )}
          </Card>
        );
      })()}
    </>
  );
};
