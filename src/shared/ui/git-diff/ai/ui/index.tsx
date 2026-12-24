import { t } from '@/shared/lib/i18n';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import type { ReviewAiDiscussions } from '../model/review/discussions';
import { DiffAiThread } from './components/thread';
export const ReviewAiThreads = ({ model }: { model: ReviewAiDiscussions }) => {
  return (
    <>
      {(() => {
        if (!model.threads.length) return null;
        return (
          <div class="mb-3 space-y-2" data-ai-review-threads>
            <details class="glass-panel rounded-lg px-3 py-2">
              <summary class="cursor-pointer text-fg-muted text-sm">
                <AiAgentIcon
                  className="me-2 inline size-4 align-text-bottom"
                  active={model.threads.some((thread) =>
                    Boolean(thread.pending),
                  )}
                />
                {t('ai.reviewThreads')}{' '}
                <span class="ms-1 text-xs">{model.threads.length}</span>
              </summary>
              <ul class="mt-2 grid gap-1">
                {model.threads.map((thread) => (
                  <li class="min-w-0">
                    <button
                      class="glass-control flex w-full min-w-0 cursor-pointer flex-col items-start rounded-md px-2.5 py-1.5 text-start text-sm"
                      type="button"
                      aria-pressed={thread === model.activeThread}
                      onClick={() => model.open(thread.id)}
                    >
                      <span class="flex min-w-0 max-w-full items-center gap-1.5 font-mono text-xs">
                        <AiAgentIcon
                          className="size-3.5 shrink-0"
                          active={Boolean(thread.pending)}
                        />
                        <span class="truncate">
                          {thread.record.original.newPath}
                        </span>
                      </span>
                      <span class="max-w-full truncate text-fg-muted text-xs">
                        {thread.history.messages[0]?.question ??
                          t('ai.privateThread')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
            {model.detachedThread && (
              <DiffAiThread
                detached
                thread={model.detachedThread}
                onClose={model.close}
                onSubmit={() => void model.submit(model.detachedThread!)}
              />
            )}
          </div>
        );
      })()}
    </>
  );
};
