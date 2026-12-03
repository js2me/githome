import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import { DiffAiThread } from '@/shared/ui/git-diff/ai/ui/components/thread';
import { DiffCommentFormRow } from '@/shared/ui/git-diff/ui/components/diff-rows';
import { HighlightedSourceCode } from '@/shared/ui/highlighted-source-code/ui';
import type { FilesPageVM } from '../../../model/vm';
import { SourceLineActions } from './source-line-actions';
import { SourceThreads } from './source-threads';

export const SourceReview = observer(({ model }: { model: FilesPageVM }) => {
  const { mrComments, selectedFilePath, fileContent, linkedLineRange } = model;
  const draft = mrComments?.draft;
  const threads = mrComments?.threads;
  if (!selectedFilePath || fileContent === null) return null;
  const canLink = Boolean(model.fileUrl());
  const canAsk = model.sourceAi.available;
  const annotations = new Map<number, ReactNode>();
  for (const [line, lineThreads] of threads?.byLine ?? []) {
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
              ?.focus({ preventScroll: true });
          }}
        />
      </>,
    );
  }

  return (
    <>
      {mrComments?.iid && (
        <p className="mb-3 text-fg-muted text-xs" role="status">
          {mrComments.posted
            ? t('files.mrLineCommentPosted', { iid: mrComments.iid })
            : mrComments.enabled
              ? t('files.mrLineCommentsHint', { iid: mrComments.iid })
              : mrComments.loading
                ? t('review.preparingDiff')
                : t('files.mrLineCommentsUnavailable')}
        </p>
      )}
      <HighlightedSourceCode
        lineAnnotations={annotations}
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
        filePath={selectedFilePath}
        content={fileContent}
        linkedRange={linkedLineRange}
        linkedLineRef={model.focusLinkedLine}
        review={
          mrComments?.enabled
            ? {
                canComment: mrComments.canComment,
                onSelect: mrComments.select,
                selection: draft,
                disabled: mrComments.mutation.isSubmitting,
                editor: draft && (
                  <DiffCommentFormRow
                    key={mrComments.draftKey}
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
                    setBody={mrComments.setBody}
                    onCancel={mrComments.cancel}
                    onSubmit={mrComments.submit}
                    errorMessage={mrComments.mutation.submitError}
                    isSubmitting={mrComments.mutation.isSubmitting}
                  />
                ),
              }
            : undefined
        }
      />
    </>
  );
});
