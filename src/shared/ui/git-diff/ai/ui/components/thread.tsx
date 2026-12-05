import { Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { AiReviewCommentResult } from '@/shared/lib/ai/types';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import type { AiAnchor, AiThreadStatus } from '../../model/context';
import type { AiDiscussionThread } from '../../model/thread';
import { AiThreadCompose, aiThreadButton } from './thread-compose';
import { DiffAiThreadMessage } from './thread-message';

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
    mergeRequest,
    jobLog,
    focus,
    readOnly,
    onClose,
    onSubmit,
  }: {
    thread: AiDiscussionThread;
    anchor?: AiAnchor;
    detached?: boolean;
    mergeRequest?: boolean;
    jobLog?: boolean;
    focus?: boolean;
    readOnly?: boolean;
    onClose?: () => void;
    onSubmit: () => void;
  }) => {
    const {
      history,
      pending,
      media,
      answer,
      error,
      status,
      publicationResult,
    } = thread;
    const statusKey =
      (status ? statusKeys[status] : undefined) ??
      (detached ? 'ai.fragmentUnattached' : undefined);
    const standalone = mergeRequest || jobLog;
    const title = t(standalone ? 'ai.chatTitle' : 'ai.privateThread');
    const label = standalone
      ? t('ai.chatLocal')
      : !anchor
        ? t('ai.fileAnchor')
        : anchor.startKey === anchor.endKey
          ? t('ai.lineAnchor', { line: anchor.start })
          : t('ai.lineRange', { start: anchor.start, end: anchor.end });

    return (
      <section
        className={`w-full min-w-0 max-w-full border-info-border bg-info-surface px-3.5 py-3 text-sm ${standalone ? 'rounded-lg border' : 'git-diff-discussion border-t'}`}
        aria-label={title}
        data-ai-diff-thread={standalone ? undefined : ''}
        data-ai-mr-chat={mergeRequest ? '' : undefined}
      >
        <header className="mb-2 flex items-center gap-2">
          <AiAgentIcon
            className="size-4 shrink-0 text-accent-blue"
            active={Boolean(pending)}
          />
          <strong>{title}</strong>
          <span className="text-fg-muted text-xs">{label}</span>
          {onClose && (
            <button
              className="glass-control ms-auto inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded"
              type="button"
              aria-label={t('ai.close')}
              onClick={onClose}
            >
              <Xmark className="size-4" aria-hidden />
            </button>
          )}
        </header>
        {statusKey && (
          <p className="mb-2 text-fg-muted text-xs" role="status">
            {t(statusKey)}
          </p>
        )}
        {history.messages.map(({ id, question, answer, attachments }) => (
          <div className="my-2 space-y-2" key={id}>
            <DiffAiThreadMessage
              author={t('ai.you')}
              text={question}
              attachments={attachments}
            />
            <DiffAiThreadMessage author="Codex" text={answer} />
          </div>
        ))}
        {pending && (
          <div className="my-2 space-y-2">
            <DiffAiThreadMessage
              author={t('ai.you')}
              text={pending.question}
              attachments={media.map(({ file }) => file.name)}
            />
            <p role="status" className="text-fg-muted">
              {t(pending.phase === 'preparing' ? 'ai.preparing' : 'ai.running')}
            </p>
            {answer && <DiffAiThreadMessage author="Codex" text={answer} />}
            <button
              className={aiThreadButton}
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
        {!pending && !readOnly && (
          <AiThreadCompose thread={thread} focus={focus} onSubmit={onSubmit} />
        )}
      </section>
    );
  },
);
