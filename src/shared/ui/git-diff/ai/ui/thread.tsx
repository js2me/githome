import { Sparkles, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { AiReviewCommentResult } from '@/shared/lib/ai/types';
import { type MessageKey, t } from '@/shared/lib/i18n';
import type { AiAnchor, AiThreadStatus } from '../model/context';
import type { AiDiscussionThread } from '../model/thread';
import { DiffAiThreadMessage } from './thread-message';

const buttonClass =
  'glass-control cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60';

const statusKeys: Partial<Record<AiThreadStatus, MessageKey>> = {
  moved: 'ai.fragmentMoved',
  changed: 'ai.fragmentChanged',
  missing: 'ai.fragmentMissing',
  outsideDiff: 'ai.fragmentOutsideDiff',
  inFile: 'ai.fragmentInFile',
  removed: 'ai.fileRemoved',
  unknown: 'ai.fragmentUnknown',
};

const publicationKeys: Record<AiReviewCommentResult, MessageKey> = {
  published: 'ai.commentPublished',
  unavailable: 'ai.commentUnavailable',
  failed: 'ai.commentFailed',
};

export const DiffAiThread = observer(
  ({
    thread,
    anchor = thread.anchor,
    detached,
    onClose,
    onSubmit,
    onPublishComment,
  }: {
    thread: AiDiscussionThread;
    anchor?: AiAnchor;
    detached?: boolean;
    onClose: () => void;
    onSubmit: () => void;
    onPublishComment?: () => void;
  }) => {
    const { history, pending, draft, answer, error, status, publicationResult } =
      thread;
    const statusKey =
      (status ? statusKeys[status] : undefined) ??
      (detached ? 'ai.fragmentUnattached' : undefined);
    const label = !anchor
      ? t('ai.fileAnchor')
      : anchor.startKey === anchor.endKey
        ? t('ai.lineAnchor', { line: anchor.start })
        : t('ai.lineRange', { start: anchor.start, end: anchor.end });

    return (
      <section
        className="git-diff-discussion w-full min-w-0 max-w-full border-info-border border-t bg-info-surface px-3.5 py-3 text-sm"
        aria-label={t('ai.privateThread')}
        data-ai-diff-thread
      >
        <header className="mb-2 flex items-center gap-2">
          <Sparkles className="size-4 shrink-0 text-accent-blue" aria-hidden />
          <strong>{t('ai.privateThread')}</strong>
          <span className="text-fg-muted text-xs">{label}</span>
          <button
            className="glass-control ms-auto inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded"
            type="button"
            aria-label={t('ai.close')}
            onClick={onClose}
          >
            <Xmark className="size-4" aria-hidden />
          </button>
        </header>
        {statusKey && (
          <p className="mb-2 text-fg-muted text-xs" role="status">
            {t(statusKey)}
          </p>
        )}
        {history.messages.map(({ id, question, answer }) => (
          <div className="my-2 space-y-2" key={id}>
            <DiffAiThreadMessage author={t('ai.you')} text={question} />
            <DiffAiThreadMessage author="Codex" text={answer} />
          </div>
        ))}
        {pending && (
          <div className="my-2 space-y-2">
            <DiffAiThreadMessage author={t('ai.you')} text={pending.question} />
            <p role="status" className="text-fg-muted">
              {t(pending.phase === 'preparing' ? 'ai.preparing' : 'ai.running')}
            </p>
            {answer && <DiffAiThreadMessage author="Codex" text={answer} />}
            <button
              className={buttonClass}
              type="button"
              onClick={thread.cancel}
            >
              {t('ai.cancel')}
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="my-2 text-red-700 dark:text-red-300">
            {t(
              error === 'workspace'
                ? 'ai.workspaceFailed'
                : error === 'revision'
                  ? 'ai.revisionFailed'
                  : 'ai.failed',
            )}
          </p>
        )}
        {publicationResult && (
          <p
            className="my-2 text-fg-muted"
            role="status"
            data-ai-publication-result={publicationResult}
          >
            {t(publicationKeys[publicationResult])}
          </p>
        )}
        {!pending && (
          <form
            className="flex flex-col items-start gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit();
            }}
          >
            <textarea
              className="w-full rounded-md border border-info-border bg-[var(--diff-canvas)] px-2.5 py-2"
              aria-label={t('ai.question')}
              placeholder={t('ai.question')}
              rows={2}
              maxLength={8000}
              value={draft}
              onChange={(event) => thread.setDraft(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (
                  event.key !== 'Enter' ||
                  (!event.ctrlKey && !event.metaKey) ||
                  event.nativeEvent.isComposing
                )
                  return;
                event.preventDefault();
                if (!event.repeat) onSubmit();
              }}
            />
            <div className="flex flex-wrap gap-2">
              <button
                className={buttonClass}
                type="submit"
                disabled={!draft.trim()}
              >
                {t('ai.send')}
              </button>
              {onPublishComment && (
                <button
                  className={buttonClass}
                  type="button"
                  disabled={!draft.trim()}
                  data-ai-publish-comment
                  onClick={onPublishComment}
                >
                  {t('ai.publishComment')}
                </button>
              )}
            </div>
          </form>
        )}
      </section>
    );
  },
);
