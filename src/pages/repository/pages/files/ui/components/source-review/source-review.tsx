import { For, type JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { DiffAiThread } from '@/shared/ui/git-diff/ai/ui/components/thread';
import { DiffCommentFormRow } from '@/shared/ui/git-diff/ui/components/diff-rows/discussions/diff-comment-form-row';
import { HighlightedSourceCode } from '@/shared/ui/highlighted-source-code/ui';
import type { FilesPageVM } from '../../../model/vm';
import { SourceLineActions } from './source-line-actions';
import { SourceThreads } from './source-threads';
export const SourceReview = ({ model }: { model: FilesPageVM }) => {
  const draft = derived(() => model.mrComments?.draft);
  const threads = derived(() => model.mrComments?.threads);
  const annotations = derived(() => {
    const annotations = new Map<number, JSX.Element>();
    for (const [line, lineThreads] of threads.value?.byLine ?? []) {
      annotations.set(
        line,
        <SourceThreads model={model} threads={lineThreads} />,
      );
    }
    const aiLine = model.sourceAi.activeLine;
    const discussion = aiLine && model.sourceAi.threads.get(aiLine);
    if (aiLine && discussion) {
      annotations.set(
        aiLine,
        <>
          {annotations.get(aiLine)}
          <DiffAiThread
            thread={discussion.thread}
            focus
            onSubmit={discussion.submit}
            onClose={() => {
              model.sourceAi.close();
              model
                .getFileViewerContent()
                ?.querySelector<HTMLButtonElement>(
                  `[data-source-ai-line="${aiLine}"]`,
                )
                ?.focus({
                  preventScroll: true,
                });
            }}
          />
        </>,
      );
    }
    return annotations;
  });
  return (
    <>
      {(() => {
        if (!model.selectedFilePath || model.fileContent === null) return null;
        const canLink = Boolean(model.fileUrl());
        const canAsk = model.sourceAi.available;
        return (
          <>
            {model.mrComments?.iid && (
              <p class="mb-3 text-fg-muted text-xs" role="status">
                {model.mrComments.posted
                  ? t('files.mrLineCommentPosted', {
                      iid: model.mrComments.iid,
                    })
                  : model.mrComments.enabled
                    ? t('files.mrLineCommentsHint', {
                        iid: model.mrComments.iid,
                      })
                    : model.mrComments.loading
                      ? t('review.preparingDiff')
                      : t('files.mrLineCommentsUnavailable')}
              </p>
            )}
            <HighlightedSourceCode
              lineAnnotations={annotations.value}
              renderLineActions={
                canLink || canAsk
                  ? (line, text) => (
                      <SourceLineActions
                        model={model}
                        line={line}
                        text={text}
                        canLink={canLink}
                        canAsk={canAsk}
                      />
                    )
                  : undefined
              }
              filePath={model.selectedFilePath}
              content={model.fileContent}
              linkedRange={model.linkedLineRange}
              linkedLineRef={model.focusLinkedLine}
              review={
                model.mrComments?.enabled
                  ? {
                      canComment: model.mrComments.canComment,
                      onSelect: model.mrComments.select,
                      selection: draft.value,
                      disabled: model.mrComments.mutation.isSubmitting,
                      editor: draft.value && (
                        <For each={[model.mrComments.draftKey]}>
                          {() => (
                            <DiffCommentFormRow
                              markdownScope={{
                                projectId: model.projectId ?? 0,
                                projectPath: model.projectPath,
                                connection: model.connection,
                              }}
                              rangeLabel={
                                draft.value!.start === draft.value!.end
                                  ? String(draft.value!.start)
                                  : `${draft.value!.start}–${draft.value!.end}`
                              }
                              draft={draft.value!.comment}
                              setBody={model.mrComments!.setBody}
                              onCancel={model.mrComments!.cancel}
                              onSubmit={model.mrComments!.submit}
                              errorMessage={
                                model.mrComments!.mutation.submitError
                              }
                              isSubmitting={
                                model.mrComments!.mutation.isSubmitting
                              }
                            />
                          )}
                        </For>
                      ),
                    }
                  : undefined
              }
            />
          </>
        );
      })()}
    </>
  );
};
