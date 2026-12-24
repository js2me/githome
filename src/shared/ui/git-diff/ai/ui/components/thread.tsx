import { mergeProps } from 'solid-js';
import type { AiReviewCommentResult } from '@/shared/lib/ai/types';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
export const DiffAiThread = (_props: {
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
  const _values = mergeProps(
    {
      get anchor() {
        return _props.thread.anchor;
      },
    },
    _props,
  );
  const statusKey = derived(
    () =>
      (_values.thread.status ? statusKeys[_values.thread.status] : undefined) ??
      (_values.detached ? 'ai.fragmentUnattached' : undefined),
  );
  const standalone = derived(() => _values.mergeRequest || _values.jobLog);
  const title = derived(() =>
    t(standalone.value ? 'ai.chatTitle' : 'ai.privateThread'),
  );
  const label = derived(() =>
    standalone.value
      ? t('ai.chatLocal')
      : !_values.anchor
        ? t('ai.fileAnchor')
        : _values.anchor.startKey === _values.anchor.endKey
          ? t('ai.lineAnchor', {
              line: _values.anchor.start,
            })
          : t('ai.lineRange', {
              start: _values.anchor.start,
              end: _values.anchor.end,
            }),
  );
  return (
    <section
      class={`w-full min-w-0 max-w-full border-info-border bg-info-surface px-3.5 py-3 text-sm ${standalone.value ? 'rounded-lg border' : 'git-diff-discussion border-t'}`}
      aria-label={title.value}
      data-ai-diff-thread={standalone.value ? undefined : ''}
      data-ai-mr-chat={_values.mergeRequest ? '' : undefined}
    >
      <header class="mb-2 flex items-center gap-2">
        <AiAgentIcon
          className="size-4 shrink-0 text-accent-blue"
          active={Boolean(_values.thread.pending)}
        />
        <strong>{title.value}</strong>
        <span class="text-fg-muted text-xs">{label.value}</span>
        {_values.onClose && (
          <button
            class="glass-control ms-auto inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded"
            type="button"
            aria-label={t('ai.close')}
            onClick={_values.onClose}
          >
            <Xmark className="size-4" aria-hidden="true" />
          </button>
        )}
      </header>
      {statusKey.value && (
        <p class="mb-2 text-fg-muted text-xs" role="status">
          {t(statusKey.value)}
        </p>
      )}
      {_values.thread.history.messages.map(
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
      {_values.thread.pending && (
        <div class="my-2 space-y-2">
          <DiffAiThreadMessage
            author={t('ai.you')}
            text={_values.thread.pending.question}
            attachments={_values.thread.media.map(({ file }) => file.name)}
          />
          <p role="status" class="text-fg-muted">
            {t(
              _values.thread.pending.phase === 'preparing'
                ? 'ai.preparing'
                : 'ai.running',
            )}
          </p>
          {_values.thread.answer && (
            <DiffAiThreadMessage author="Codex" text={_values.thread.answer} />
          )}
          <button
            class={aiThreadButton}
            type="button"
            onClick={_values.thread.cancel}
          >
            {t('ai.cancel')}
          </button>
        </div>
      )}
      {_values.thread.error && (
        <p role="alert" class="my-2 text-red-700 dark:text-red-300">
          {t(
            _values.thread.error === 'workspace'
              ? 'ai.workspaceFailed'
              : _values.thread.error === 'revision'
                ? 'ai.revisionFailed'
                : 'ai.failed',
          )}
        </p>
      )}
      {_values.thread.publicationResult && (
        <p
          class="my-2 text-fg-muted"
          role="status"
          data-ai-publication-result={_values.thread.publicationResult}
        >
          {t(publicationKeys[_values.thread.publicationResult])}
        </p>
      )}
      {!_values.thread.pending && !_values.readOnly && (
        <AiThreadCompose
          thread={_values.thread}
          focus={_values.focus}
          onSubmit={_values.onSubmit}
        />
      )}
    </section>
  );
};
