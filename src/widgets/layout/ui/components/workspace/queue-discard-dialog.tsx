import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { WorkspaceTabsVM } from '../../../model/workspace/workspace-tabs';

export function QueueDiscardDialog() {
  const model = useViewModel(WorkspaceTabsVM);
  return (
    <Show when={model.closePrompt}>
      {(prompt) => (
        <Portal>
          <ConfirmDialog
            className="workbench-discard-queue"
            title={t(
              prompt().others ? 'workbench.closeOtherTabs' : 'files.closeTab',
            )}
            danger
            confirmLabel={t('files.discardQueue')}
            onConfirm={model.discardQueues}
            onCancel={model.globals.navigation.files.queues.cancel}
          >
            <p>{t('files.queueLoss')}</p>
            <ul class="mt-3 divide-y divide-[var(--glass-border)] rounded-lg bg-canvas-subtle px-3">
              <For each={prompt().rows}>
                {(row) => (
                  <li class="grid min-w-0 gap-1 py-2.5">
                    <strong>{row.repository}</strong>
                    {row.account && (
                      <small class="text-fg-muted">{row.account}</small>
                    )}
                    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <code class="min-w-0 text-xs" dir="ltr">
                        {row.base && row.base !== row.branch && (
                          <>{row.base} → </>
                        )}
                        {row.branch}
                      </code>
                      <span class="text-fg-muted text-xs">
                        {t('files.queuedOperations', { count: row.count })}
                      </span>
                    </div>
                  </li>
                )}
              </For>
            </ul>
          </ConfirmDialog>
        </Portal>
      )}
    </Show>
  );
}
