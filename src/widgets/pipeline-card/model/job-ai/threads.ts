import { action, observable } from '@xmob/core';
import type { GitHomeAiApi } from '@/shared/lib/ai/types';
import { t } from '@/shared/lib/i18n';
import type { AiThreadSnapshot } from '@/shared/ui/git-diff/ai/model/context';
import {
  type AiMessage,
  readAiHistory,
  writeAiHistory,
} from '@/shared/ui/git-diff/ai/model/history';
import { AiDiscussionThread } from '@/shared/ui/git-diff/ai/model/thread';

const jobHistoryKey = (scope: string) => `pipeline-job-group:${scope}`;

class JobLogThreads {
  private readonly threads = observable.map<string, AiDiscussionThread>(
    undefined,
    { deep: false },
  );

  constructor(private readonly api: GitHomeAiApi) {}

  get(scope: string) {
    return this.threads.get(scope);
  }

  hasHistory(scope: string, legacyKeys: readonly string[]) {
    return [jobHistoryKey(scope), ...legacyKeys].some(
      (key) => readAiHistory(key).messages.length > 0,
    );
  }

  @action ensure(
    scope: string,
    snapshot: AiThreadSnapshot,
    legacyKeys: readonly string[],
  ) {
    const thread = this.get(scope);
    const historyKey = jobHistoryKey(scope);
    const history = thread?.history ?? readAiHistory(historyKey);
    const messages = new Map<string, AiMessage>();
    for (const key of legacyKeys) {
      for (const message of readAiHistory(key).messages) {
        messages.set(message.id, message);
      }
    }
    for (const message of history.messages) messages.set(message.id, message);
    const imported = messages.size > history.messages.length;
    const mergedHistory = imported
      ? { messages: [...messages.values()] }
      : history;
    if (thread) {
      if (imported)
        thread.updateRecord({ ...thread.record, history: mergedHistory });
      return;
    }
    if (imported) writeAiHistory(historyKey, mergedHistory);
    this.threads.set(
      scope,
      new AiDiscussionThread(
        {
          id: scope,
          original: snapshot,
          latest: snapshot,
          history: mergedHistory,
          updatedAt: 0,
        },
        this.api,
        ({ history }) => writeAiHistory(historyKey, history),
        t('pipelines.aiSuggestedQuestion'),
      ),
    );
  }
}

// The job log can unmount while Codex is still streaming.
const stores = new WeakMap<GitHomeAiApi, JobLogThreads>();

export function jobLogThreads(api: GitHomeAiApi) {
  let store = stores.get(api);
  if (!store) {
    store = new JobLogThreads(api);
    stores.set(api, store);
  }
  return store;
}
