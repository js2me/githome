import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';

export function QueueCount(props: { count: number }) {
  const label = () => t('files.queuedOperations', { count: props.count });
  return (
    <Show when={props.count > 0}>
      <span
        data-workbench-queued={props.count}
        class="shrink-0 rounded-md bg-amber-100 px-1.5 text-center font-semibold text-amber-900 text-xs tabular-nums dark:bg-amber-900/60 dark:text-amber-200"
        title={label()}
      >
        <span aria-hidden="true">{props.count}</span>
        <span class="sr-only">{label()}</span>
      </span>
    </Show>
  );
}
