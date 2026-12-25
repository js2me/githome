import { createMemo, Show } from 'solid-js';
import type { AiReviewCommentResult } from '@/shared/lib/ai/types';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { Xmark } from '@/shared/lib/solid/icons';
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
export const DiffAiThread = (props: {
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
  const statusKey = () =>
    (props.thread.status ? statusKeys[props.thread.status] : undefined) ??
    (props.detached ? 'ai.fragmentUnattached' : undefined);
  const standalone = () => props.mergeRequest || props.jobLog;
  const title = createMemo(() =>
    t(standalone() ? 'ai.chatTitle' : 'ai.privateThread'),
  );
  const label = createMemo(() => {
    if (standalone()) return t('ai.chatLocal');
    const anchor = props.anchor ?? props.thread.anchor;
    if (!anchor) return t('ai.fileAnchor');
    return anchor.startKey === anchor.endKey
      ? t('ai.lineAnchor', { line: anchor.start })
      : t('ai.lineRange', { start: anchor.start, end: anchor.end });
  });
  return (
    <section
      class={`w-full min-w-0 max-w-full border-info-border bg-info-surface px-3.5 py-3 text-sm ${standalone() ? 'rounded-lg border' : 'git-diff-discussion border-t'}`}
      aria-label={title()}
      data-ai-diff-thread={standalone() ? undefined : ''}
      data-ai-mr-chat={props.mergeRequest ? '' : undefined}
    >
      <header class="mb-2 flex items-center gap-2">
        <AiAgentIcon
          className="size-4 shrink-0 text-accent-blue"
          active={Boolean(props.thread.pending)}
        />
        <strong>{title()}</strong>
        <span class="text-fg-muted text-xs">{label()}</span>
        {props.onClose && (
          <button
            class="glass-control ms-auto inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded"
            type="button"
            aria-label={t('ai.close')}
            onClick={props.onClose}
          >
            <Xmark className="size-4" aria-hidden="true" />
          </button>
        )}
      </header>
      <Show when={statusKey()}>
        {(key) => (
          <p class="mb-2 text-fg-muted text-xs" role="status">
            {t(key())}
          </p>
        )}
      </Show>
      {props.thread.history.messages.map(
        ({ question, answer, attachments }) => (
          <div class="my-2 space-y-2">
            <DiffAiThreadMessage
              author={t('ai.you')}
              text={question}
              attachments={attachments}
            />
            <DiffAiThreadMessage author="Codex" text={answer} />
          </div>
        ),
      )}
      {props.thread.pending && (
        <div class="my-2 space-y-2">
          <DiffAiThreadMessage
            author={t('ai.you')}
            text={props.thread.pending.question}
            attachments={props.thread.media.map(({ file }) => file.name)}
          />
          <p role="status" class="text-fg-muted">
            {t(
              props.thread.pending.phase === 'preparing'
                ? 'ai.preparing'
                : 'ai.running',
            )}
          </p>
          {props.thread.answer && (
            <DiffAiThreadMessage author="Codex" text={props.thread.answer} />
          )}
          <button
            class={aiThreadButton}
            type="button"
            onClick={props.thread.cancel}
          >
            {t('ai.cancel')}
          </button>
        </div>
      )}
      {props.thread.error && (
        <p role="alert" class="my-2 text-red-700 dark:text-red-300">
          {t(
            props.thread.error === 'workspace'
              ? 'ai.workspaceFailed'
              : props.thread.error === 'revision'
                ? 'ai.revisionFailed'
                : 'ai.failed',
          )}
        </p>
      )}
      {props.thread.publicationResult && (
        <p
          class="my-2 text-fg-muted"
          role="status"
          data-ai-publication-result={props.thread.publicationResult}
        >
          {t(publicationKeys[props.thread.publicationResult])}
        </p>
      )}
      {!props.thread.pending && !props.readOnly && (
        <AiThreadCompose
          thread={props.thread}
          focus={props.focus}
          onSubmit={props.onSubmit}
        />
      )}
    </section>
  );
};
