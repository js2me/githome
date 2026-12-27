import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import {
  AI_MEDIA_COUNT,
  AI_MEDIA_TOTAL_BYTES,
  type AiMediaType,
  aiMediaSizeLimit,
} from '@/shared/lib/ai/media';
import {
  getCodexSelection,
  getCodexSystemPrompt,
} from '@/shared/lib/ai/preferences';
import {
  type AiReviewCommentResult,
  type AiTask,
  type GitHomeAiApi,
  isAiReviewCommentBody,
} from '@/shared/lib/ai/types';
import { getLanguage, t } from '@/shared/lib/i18n';
import {
  type AiThreadStatus,
  type AiThreadTarget,
  isSameAiAttachment,
  isSameAiRevision,
  serializeAiTarget,
} from './context';
import type { AiThreadRecord } from './history';
import { inferAiTask } from './infer-task';
import { aiFileType, readAiMedia } from './media';

export type AiTargetResolver = (
  signal: AbortSignal,
) => AiThreadTarget | Promise<AiThreadTarget>;

export type AiCommentPublisher = (
  body: string,
  signal: AbortSignal,
) => Promise<AiReviewCommentResult>;

interface AiSubmitOptions {
  task?: AiTask;
  fullAccess?: true;
  resolvePublisher?: (target: AiThreadTarget) => AiCommentPublisher | undefined;
  authorizeEdit?: (target: AiThreadTarget) => boolean;
  mutationSignal?: AbortSignal;
}

async function getInstructionsKey(
  systemPrompt: string,
  language: string,
  fullAccess?: true,
) {
  const encoded = new TextEncoder().encode(
    JSON.stringify([
      fullAccess ? 'full-access-chat-v2' : 'local-git-v2',
      language,
      systemPrompt,
    ]),
  );
  const hash = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

function createReportHandler(
  read: AiThreadTarget['readPipeline'],
  finish:
    | ((callId: string, report: string | null) => Promise<void>)
    | undefined,
  signal: AbortSignal,
) {
  if (!read || !finish) return;
  let started = false;
  return async (callId: string) => {
    if (started || signal.aborted) return;
    started = true;
    const report = await read(
      AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
    ).catch(() => null);
    if (!signal.aborted) await finish(callId, report);
  };
}

export class AiDiscussionThread {
  @observable accessor draft: string;
  @observableRef accessor media: {
    file: File;
    type: AiMediaType;
    id: string;
    previewUrl?: string;
  }[] = [];
  @observable accessor mediaError: 'format' | 'limit' | 'read' | null = null;
  @observable accessor pending: {
    phase: 'preparing' | 'running';
    question: string;
  } | null = null;
  @observable accessor answer = '';
  @observable accessor error: 'revision' | 'workspace' | 'codex' | null = null;
  @observable accessor publicationResult: AiReviewCommentResult | null = null;
  @observable accessor status: AiThreadStatus | undefined;
  @observableRef accessor record: AiThreadRecord;

  private requestId?: string;
  private requestStarted = false;
  private targetController?: AbortController;

  constructor(
    record: AiThreadRecord,
    private readonly api: GitHomeAiApi,
    private readonly save: (record: AiThreadRecord) => void,
    initialDraft = t('ai.suggestedQuestion'),
  ) {
    this.record = record;
    this.status = record.lastStatus;
    this.draft = this.history.messages.length ? '' : initialDraft;
  }

  get id() {
    return this.record.id;
  }

  get history() {
    return this.record.history;
  }

  get anchor() {
    return this.record.latest.anchor ?? this.record.original.anchor;
  }

  @actionBound setDraft(draft: string) {
    this.draft = draft;
  }

  @actionBound addMedia(files: Iterable<File>) {
    const next = [...this.media];
    let total = next.reduce((size, item) => size + item.file.size, 0);
    this.mediaError = null;
    for (const file of files) {
      const type = aiFileType(file);
      if (!type || !file.size) {
        this.mediaError = 'format';
        continue;
      }
      if (
        next.length >= AI_MEDIA_COUNT ||
        file.size > aiMediaSizeLimit(type) ||
        total + file.size > AI_MEDIA_TOTAL_BYTES
      ) {
        this.mediaError = 'limit';
        continue;
      }
      next.push({
        file,
        type,
        id: crypto.randomUUID(),
        ...(type.startsWith('image/') && {
          previewUrl: URL.createObjectURL(file),
        }),
      });
      total += file.size;
    }
    this.media = next;
  }

  @actionBound removeMedia(id: string) {
    const previewUrl = this.media.find((item) => item.id === id)?.previewUrl;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    this.media = this.media.filter((item) => item.id !== id);
    this.mediaError = null;
  }

  @actionBound private clearMedia() {
    for (const { previewUrl } of this.media) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    }
    this.media = [];
  }

  private focusFrame = 0;

  readonly focusQuestion = (element: HTMLTextAreaElement | null) => {
    if (this.focusFrame) cancelAnimationFrame(this.focusFrame);
    this.focusFrame = element
      ? requestAnimationFrame(() => {
          this.focusFrame = 0;
          if (!element.closest('[hidden]')) element.focus();
        })
      : 0;
  };

  @actionBound updateRecord(record: AiThreadRecord) {
    this.record = record;
    this.save(record);
  }

  @actionBound async submit(
    resolveTarget: AiTargetResolver,
    {
      task: taskOverride,
      fullAccess,
      resolvePublisher,
      authorizeEdit,
      mutationSignal,
    }: AiSubmitOptions = {},
  ) {
    if ((!this.draft.trim() && !this.media.length) || this.pending) return;
    const requestId = crypto.randomUUID();
    const question = this.draft.trim() || t('ai.mediaQuestion');
    const media = this.media;
    const task = taskOverride ?? inferAiTask(question);
    const selection = getCodexSelection(task);
    const systemPrompt = getCodexSystemPrompt().trim();
    const language = getLanguage();
    this.requestId = requestId;
    this.requestStarted = false;
    const controller = new AbortController();
    this.targetController = controller;
    this.pending = { phase: 'preparing', question };
    this.answer = '';
    this.error = null;
    this.mediaError = null;
    this.publicationResult = null;
    let unsubscribe: (() => void) | undefined;
    try {
      const [resolved, instructionsKey, attachments] = await Promise.all([
        resolveTarget(controller.signal),
        getInstructionsKey(systemPrompt, language, fullAccess),
        Promise.all(
          media.map(({ file, type }) =>
            readAiMedia(file, type, controller.signal),
          ),
        ).catch((error) => {
          runInAction(() => {
            if (this.requestId === requestId) this.mediaError = 'read';
          });
          throw error;
        }),
      ]);
      if (this.requestId !== requestId) return;
      if (resolved.snapshot.revision !== resolved.context.workspace.revision) {
        throw new Error('The latest diff does not match the review checkout');
      }
      const target = {
        ...resolved,
        snapshot: {
          ...resolved.snapshot,
          repositoryUrl: resolved.context.workspace.repositoryUrl,
        },
      };

      runInAction(() => {
        this.status = target.status;
      });
      const canEdit = Boolean(
        task === 'discuss' &&
          target.context.workspace.push &&
          !mutationSignal?.aborted &&
          authorizeEdit?.(target),
      );
      const finishReviewComment = this.api.finishReviewComment;
      const finishPipeline = createReportHandler(
        target.readPipeline,
        this.api.finishPipelineRead?.bind(this.api, requestId),
        controller.signal,
      );
      const finishDiscussions = createReportHandler(
        target.readDiscussions,
        this.api.finishDiscussionsRead?.bind(this.api, requestId),
        controller.signal,
      );
      const publish =
        !mutationSignal?.aborted &&
        finishReviewComment &&
        resolvePublisher?.(target);
      if (canEdit || publish)
        mutationSignal?.addEventListener('abort', this.cancel, { once: true });
      const { original, latest, history } = this.record;
      // Job output can change between turns and must be included each time.
      const isolated = Boolean(
        publish ||
          canEdit ||
          finishPipeline ||
          finishDiscussions ||
          target.jobLog,
      );
      // Codex cannot replace instructions or add tools in a live native thread.
      const threadId =
        !isolated &&
        isSameAiRevision(latest, target.snapshot) &&
        history.instructionsKey === instructionsKey
          ? history.threadId
          : undefined;
      const serialized = serializeAiTarget(
        target,
        target.scope === 'source' && !history.messages.length
          ? undefined
          : latest,
        target.scope === 'source' && !history.messages.length
          ? undefined
          : original,
        threadId ? [] : history.messages,
      );
      let attemptedCall: string | undefined;
      const finishPublication = async (callId: string, body: string) => {
        if (!finishReviewComment || attemptedCall === callId) return;
        const allowed = publish && attemptedCall === undefined;
        let result: AiReviewCommentResult = 'unavailable';
        if (allowed) {
          attemptedCall = callId;
          if (!controller.signal.aborted && isAiReviewCommentBody(body)) {
            try {
              result = await publish(body.trim(), controller.signal);
            } catch {
              result = controller.signal.aborted ? 'unavailable' : 'failed';
            }
          }
          runInAction(() => {
            if (this.requestId === requestId) this.publicationResult = result;
          });
        }
        await finishReviewComment.call(this.api, requestId, callId, result);
      };
      unsubscribe = this.api.subscribe((event) => {
        if (event.requestId !== requestId || this.requestId !== requestId)
          return;
        if (event.type === 'publish-review-comment') {
          void finishPublication(event.callId, event.body).catch(() => {});
          return;
        }
        if (
          event.type === 'read-discussions' ||
          event.type === 'read-pipeline'
        ) {
          const finish =
            event.type === 'read-discussions'
              ? finishDiscussions
              : finishPipeline;
          void finish?.(event.callId).catch(() => {});
          return;
        }
        runInAction(() => {
          if (event.type === 'running')
            this.pending = { phase: 'running', question };
          else this.answer += event.delta;
        });
      });
      this.requestStarted = true;
      const result = await this.api.run({
        requestId,
        task,
        ...(fullAccess && { fullAccess }),
        ...selection,
        threadId,
        ...(publish && { canPublishComment: true }),
        ...(canEdit && { canEdit: true }),
        ...(finishPipeline && { canReadPipeline: true }),
        ...(finishDiscussions && { canReadDiscussions: true }),
        workspace: target.context.workspace,
        systemPrompt,
        language,
        question,
        context: serialized,
        ...(attachments.length ? { attachments } : {}),
      });
      runInAction(() => {
        if (this.requestId !== requestId) return;
        if (result.status === 'error') this.error = result.stage;
        if (result.status !== 'ok') return;
        this.updateRecord({
          ...this.record,
          original:
            (target.scope !== undefined && !history.messages.length) ||
            (original.legacy && isSameAiAttachment(original, target.snapshot))
              ? target.snapshot
              : original,
          latest: target.snapshot,
          lastStatus: target.status,
          lastAttached:
            (target.snapshot.anchor || !original.anchor) &&
            (!target.status ||
              ['same', 'moved', 'changed'].includes(target.status))
              ? target.snapshot
              : (this.record.lastAttached ?? original),
          history: {
            threadId: isolated ? undefined : result.threadId,
            instructionsKey,
            messages: [
              ...this.history.messages,
              {
                id: requestId,
                question,
                answer: result.text,
                ...(attachments.length
                  ? { attachments: attachments.map(({ name }) => name) }
                  : {}),
              },
            ],
          },
          updatedAt: Date.now(),
        });
        this.draft = '';
        this.clearMedia();
      });
      // Native Git or MCP mutations in the chat don't report through the host commit tool.
      return result.status === 'ok' && Boolean(result.pushed || fullAccess);
    } catch {
      runInAction(() => {
        if (this.requestId === requestId && !this.mediaError)
          this.error = this.requestStarted ? 'codex' : 'revision';
      });
    } finally {
      mutationSignal?.removeEventListener('abort', this.cancel);
      unsubscribe?.();
      controller.abort();
      runInAction(() => {
        if (this.requestId === requestId) this.clearRequest();
      });
    }
  }

  private clearRequest() {
    this.requestId = undefined;
    this.requestStarted = false;
    this.targetController = undefined;
    this.pending = null;
    this.answer = '';
  }

  @actionBound cancel() {
    if (!this.requestId) return;
    this.targetController?.abort();
    if (this.requestStarted)
      void this.api.cancel(this.requestId).catch(() => {});
    else this.clearRequest();
  }

  dispose() {
    this.cancel();
    this.clearMedia();
  }
}
