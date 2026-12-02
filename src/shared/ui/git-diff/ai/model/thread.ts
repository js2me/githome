import { actionBound, observable, observableRef, runInAction } from 'mobx';
import {
  getCodexSelection,
  getCodexSystemPrompt,
} from '@/shared/lib/ai/preferences';
import {
  type AiForgeAccess,
  type AiReviewCommentResult,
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

export type AiTargetResolver = (
  signal: AbortSignal,
) => AiThreadTarget | Promise<AiThreadTarget>;

export type AiCommentPublisher = (
  body: string,
  signal: AbortSignal,
) => Promise<AiReviewCommentResult>;

interface AiSubmitOptions {
  resolvePublisher?: (target: AiThreadTarget) => AiCommentPublisher | undefined;
  authorizeForgeWrite?: (target: AiThreadTarget) => boolean;
  mutationSignal?: AbortSignal;
}

async function getInstructionsKey(systemPrompt: string, language: string) {
  const encoded = new TextEncoder().encode(
    JSON.stringify([language, systemPrompt]),
  );
  const hash = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export class AiDiscussionThread {
  @observable accessor draft: string;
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
  ) {
    this.record = record;
    this.status = record.lastStatus;
    this.draft = this.history.messages.length ? '' : t('ai.suggestedQuestion');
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

  @actionBound updateRecord(record: AiThreadRecord) {
    this.record = record;
    this.save(record);
  }

  @actionBound async submit(
    resolveTarget: AiTargetResolver,
    {
      resolvePublisher,
      authorizeForgeWrite,
      mutationSignal,
    }: AiSubmitOptions = {},
  ) {
    if (!this.draft.trim() || this.pending) return;
    const requestId = crypto.randomUUID();
    const question = this.draft.trim();
    const task = inferAiTask(question);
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
    this.publicationResult = null;
    let unsubscribe: (() => void) | undefined;
    try {
      const [resolved, instructionsKey] = await Promise.all([
        resolveTarget(controller.signal),
        getInstructionsKey(systemPrompt, language),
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
      const forge = target.context.forge;
      const write = !mutationSignal?.aborted && authorizeForgeWrite?.(target);
      const forgeAccess: AiForgeAccess | undefined = forge && {
        ...forge,
        mode: write ? 'write' : 'read',
      };
      const finishReviewComment = this.api.finishReviewComment;
      const publish =
        !mutationSignal?.aborted &&
        (!forgeAccess || forgeAccess.mode === 'write') &&
        finishReviewComment &&
        resolvePublisher?.(target);
      if (forgeAccess?.mode === 'write' || publish)
        mutationSignal?.addEventListener('abort', this.cancel, { once: true });
      const { original, latest, history } = this.record;
      const isolated = Boolean(publish || forgeAccess);
      // Codex cannot replace instructions or add tools in a live native thread.
      const threadId =
        !isolated &&
        isSameAiRevision(latest, target.snapshot) &&
        history.instructionsKey === instructionsKey
          ? history.threadId
          : undefined;
      const serialized = serializeAiTarget(
        target,
        latest,
        original,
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
        ...selection,
        threadId,
        ...(publish && { canPublishComment: true }),
        ...(forgeAccess && { forge: forgeAccess }),
        workspace: target.context.workspace,
        systemPrompt,
        language,
        question,
        context: serialized,
      });
      runInAction(() => {
        if (this.requestId !== requestId) return;
        if (result.status === 'error') this.error = result.stage;
        if (result.status !== 'ok') return;
        this.updateRecord({
          ...this.record,
          original:
            original.legacy && isSameAiAttachment(original, target.snapshot)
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
              { id: requestId, question, answer: result.text },
            ],
          },
          updatedAt: Date.now(),
        });
        this.draft = '';
      });
    } catch {
      runInAction(() => {
        if (this.requestId === requestId)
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
  }
}
