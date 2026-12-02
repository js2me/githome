import { actionBound, observable, observableRef, runInAction } from 'mobx';
import { getCodexSelection } from '@/shared/lib/ai/preferences';
import type { AiReviewContext, GitHomeAiApi } from '@/shared/lib/ai/types';
import { t } from '@/shared/lib/i18n';
import type { AiAnchor } from './context';
import { type AiHistory, readAiHistory, writeAiHistory } from './history';
import { inferAiTask } from './infer-task';

export class AiDiscussionThread {
  @observable accessor draft: string;
  @observable accessor pending: {
    phase: 'preparing' | 'running';
    question: string;
  } | null = null;
  @observable accessor answer = '';
  @observable accessor error: 'workspace' | 'codex' | null = null;
  @observableRef accessor history: AiHistory;

  private requestId?: string;

  constructor(
    private readonly key: string,
    readonly anchor: AiAnchor | undefined,
    private readonly context: AiReviewContext,
    private readonly serializedContext: string,
    private readonly api: GitHomeAiApi,
  ) {
    this.history = readAiHistory(key);
    this.draft = this.history.messages.length ? '' : t('ai.suggestedQuestion');
  }

  @actionBound setDraft(draft: string) {
    this.draft = draft;
  }

  @actionBound async submit() {
    if (!this.draft.trim() || this.pending) return;
    const requestId = crypto.randomUUID();
    const question = this.draft.trim();
    const task = inferAiTask(question);
    const selection = getCodexSelection(task);
    this.requestId = requestId;
    this.pending = { phase: 'preparing', question };
    this.answer = '';
    this.error = null;
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = this.api.subscribe((event) => {
        if (event.requestId !== requestId || this.requestId !== requestId)
          return;
        runInAction(() => {
          if (event.type === 'running')
            this.pending = { phase: 'running', question };
          else this.answer += event.delta;
        });
      });
      const result = await this.api.run({
        requestId,
        task,
        ...selection,
        threadId: this.history.threadId,
        workspace: this.context.workspace,
        question,
        context: this.serializedContext,
      });
      runInAction(() => {
        if (this.requestId !== requestId) return;
        if (result.status === 'error') this.error = result.stage;
        if (result.status !== 'ok') return;
        this.history = {
          threadId: result.threadId,
          messages: [
            ...this.history.messages,
            { id: requestId, question, answer: result.text },
          ],
        };
        writeAiHistory(this.key, this.history);
        this.draft = '';
      });
    } catch {
      runInAction(() => {
        if (this.requestId === requestId) this.error = 'codex';
      });
    } finally {
      unsubscribe?.();
      runInAction(() => {
        if (this.requestId !== requestId) return;
        this.requestId = undefined;
        this.pending = null;
        this.answer = '';
      });
    }
  }

  @actionBound cancel() {
    if (this.requestId) void this.api.cancel(this.requestId).catch(() => {});
  }

  dispose() {
    this.cancel();
  }
}
