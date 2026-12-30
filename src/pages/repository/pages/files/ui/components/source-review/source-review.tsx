import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, type JSX, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { DiffAiThread } from '@/shared/ui/git-diff/ai/ui/components/thread';
import { DiffCommentFormRow } from '@/shared/ui/git-diff/ui/components/diff-rows/discussions/diff-comment-form-row';
import { HighlightedSourceCode } from '@/shared/ui/highlighted-source-code/ui';
import { FilesPageVM } from '../../../model/vm';
import { SourceLineActions } from './source-line-actions';
import { SourceThreads } from './source-threads';
export const SourceReview = () => {
  const model = useViewModel(FilesPageVM);

  const annotations = createMemo(() => {
    const annotations = new Map<number, JSX.Element>();
    for (const [line, lineThreads] of model.mrComments?.threads?.byLine ?? []) {
      annotations.set(line, <SourceThreads threads={lineThreads} />);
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
  const canLink = () => Boolean(model.fileUrl());
  return (
    <>
      {model.selectedFilePath && model.fileContent !== null && (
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
            lineAnnotations={annotations()}
            renderLineActions={
              canLink() || model.sourceAi.available
                ? (line, text) => (
                    <SourceLineActions
                      line={line}
                      text={text}
                      canLink={canLink()}
                      canAsk={model.sourceAi.available}
                    />
                  )
                : undefined
            }
            filePath={model.selectedFilePath}
            content={model.fileContent}
            linkedRange={model.activeLines}
            linkedLineRef={
              model.selectedLines ? undefined : model.focusLinkedLine
            }
            onSelectLine={
              canLink() && !model.mrComments?.enabled
                ? model.selectLine
                : undefined
            }
            review={
              model.mrComments?.enabled
                ? {
                    canComment: model.mrComments.canComment,
                    onSelect: model.mrComments.select,
                    selection: model.mrComments.draft,
                    disabled: model.mrComments.mutation.isSubmitting,
                    editor: () => (
                      <Show when={model.mrComments?.draft} keyed>
                        {(draft) => {
                          const comments = model.mrComments!;
                          return (
                            <DiffCommentFormRow
                              markdownScope={{
                                projectId: model.projectId ?? 0,
                                projectPath: model.projectPath,
                                connection: model.connection,
                              }}
                              rangeLabel={
                                draft.start === draft.end
                                  ? String(draft.start)
                                  : `${draft.start}–${draft.end}`
                              }
                              draft={draft.comment}
                              setBody={comments.setBody}
                              onCancel={comments.cancel}
                              onSubmit={comments.submit}
                              errorMessage={comments.mutation.submitError}
                              isSubmitting={comments.mutation.isSubmitting}
                            />
                          );
                        }}
                      </Show>
                    ),
                  }
                : undefined
            }
          />
        </>
      )}
    </>
  );
};
