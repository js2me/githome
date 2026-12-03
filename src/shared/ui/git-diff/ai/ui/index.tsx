import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import type { ReviewAiDiscussions } from '../model/review/discussions';
import { DiffAiThread } from './components/thread';

export const ReviewAiThreads = observer(
  ({ model }: { model: ReviewAiDiscussions }) => {
    const { threads, detachedThread, activeThread } = model;
    if (!threads.length) return null;
    return (
      <div className="mb-3 space-y-2" data-ai-review-threads>
        <details className="glass-panel rounded-lg px-3 py-2">
          <summary className="cursor-pointer text-fg-muted text-sm">
            <AiAgentIcon
              className="me-2 inline size-4 align-text-bottom"
              active={threads.some((thread) => Boolean(thread.pending))}
            />
            {t('ai.reviewThreads')}{' '}
            <span className="ms-1 text-xs">{threads.length}</span>
          </summary>
          <ul className="mt-2 grid gap-1">
            {threads.map((thread) => (
              <li key={thread.id} className="min-w-0">
                <button
                  className="glass-control flex w-full min-w-0 cursor-pointer flex-col items-start rounded-md px-2.5 py-1.5 text-start text-sm"
                  type="button"
                  aria-pressed={thread === activeThread}
                  onClick={() => model.open(thread.id)}
                >
                  <span className="flex min-w-0 max-w-full items-center gap-1.5 font-mono text-xs">
                    <AiAgentIcon
                      className="size-3.5 shrink-0"
                      active={Boolean(thread.pending)}
                    />
                    <span className="truncate">
                      {thread.record.original.newPath}
                    </span>
                  </span>
                  <span className="max-w-full truncate text-fg-muted text-xs">
                    {thread.history.messages[0]?.question ??
                      t('ai.privateThread')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </details>
        {detachedThread && (
          <DiffAiThread
            detached
            thread={detachedThread}
            onClose={model.close}
            onSubmit={() => void model.submit(detachedThread)}
          />
        )}
      </div>
    );
  },
);
