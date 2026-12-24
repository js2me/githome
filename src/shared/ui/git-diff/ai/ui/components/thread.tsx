import { createMemo, mergeProps, Show } from 'solid-js';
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
  const values = mergeProps(
    {
      get anchor() {
        return props.thread.anchor;
      },
    },
    props,
  );
  const statusKey = () =>
    (values.thread.status ? statusKeys[values.thread.status] : undefined) ??
    (values.detached ? 'ai.fragmentUnattached' : undefined);
  const standalone = () => values.mergeRequest || values.jobLog;
  const title = createMemo(() =>
    t(standalone() ? 'ai.chatTitle' : 'ai.privateThread'),
  );
  const label = createMemo(() =>
    standalone()
      ? t('ai.chatLocal')
      : !values.anchor
        ? t('ai.fileAnchor')
        : values.anchor.startKey === values.anchor.endKey
          ? t('ai.lineAnchor', {
              line: values.anchor.start,
            })
          : t('ai.lineRange', {
              start: values.anchor.start,
              end: values.anchor.end,
            }),
  );
  return (
    <section
      class={`w-full min-w-0 max-w-full border-info-border bg-info-surface px-3.5 py-3 text-sm ${standalone() ? 'rounded-lg border' : 'git-diff-discussion border-t'}`}
      aria-label={title()}
      data-ai-diff-thread={standalone() ? undefined : ''}
      data-ai-mr-chat={values.mergeRequest ? '' : undefined}
    >
      <header class="mb-2 flex items-center gap-2">
        <AiAgentIcon
          className="size-4 shrink-0 text-accent-blue"
          active={Boolean(values.thread.pending)}
        />
        <strong>{title()}</strong>
        <span class="text-fg-muted text-xs">{label()}</span>
        {values.onClose && (
          <button
            class="glass-control ms-auto inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded"
            type="button"
            aria-label={t('ai.close')}
            onClick={values.onClose}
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
      {values.thread.history.messages.map(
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
      {values.thread.pending && (
        <div class="my-2 space-y-2">
          <DiffAiThreadMessage
            author={t('ai.you')}
            text={values.thread.pending.question}
            attachments={values.thread.media.map(({ file }) => file.name)}
          />
          <p role="status" class="text-fg-muted">
            {t(
              values.thread.pending.phase === 'preparing'
                ? 'ai.preparing'
                : 'ai.running',
            )}
          </p>
          {values.thread.answer && (
            <DiffAiThreadMessage author="Codex" text={values.thread.answer} />
          )}
          <button
            class={aiThreadButton}
            type="button"
            onClick={values.thread.cancel}
          >
            {t('ai.cancel')}
          </button>
        </div>
      )}
      {values.thread.error && (
        <p role="alert" class="my-2 text-red-700 dark:text-red-300">
          {t(
            values.thread.error === 'workspace'
              ? 'ai.workspaceFailed'
              : values.thread.error === 'revision'
                ? 'ai.revisionFailed'
                : 'ai.failed',
          )}
        </p>
      )}
      {values.thread.publicationResult && (
        <p
          class="my-2 text-fg-muted"
          role="status"
          data-ai-publication-result={values.thread.publicationResult}
        >
          {t(publicationKeys[values.thread.publicationResult])}
        </p>
      )}
      {!values.thread.pending && !values.readOnly && (
        <AiThreadCompose
          thread={values.thread}
          focus={values.focus}
          onSubmit={values.onSubmit}
        />
      )}
    </section>
  );
};
