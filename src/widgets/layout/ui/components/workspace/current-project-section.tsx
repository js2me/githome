import { useViewModel } from 'mobx-view-model-solid';
import { onCleanup, onMount, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { CodeCommit } from '@/shared/lib/solid/icons';
import { revealWorkbenchTab } from '@/shared/ui/workbench/model/tab-focus';
import { LayoutVM } from '../../../model/vm';

function keepVisible(element: HTMLSpanElement) {
  onMount(() => {
    // Leave room for the first saved tab when the header overflows.
    const observer = new ResizeObserver(() =>
      revealWorkbenchTab(element, 'start'),
    );
    observer.observe(element);
    if (element.parentElement) observer.observe(element.parentElement);
    onCleanup(() => observer.disconnect());
  });
}

// List and overview pages are not saved tabs. Show their location without
// taking over the Files tab, which keeps its own branch, path and queue.
export function CurrentProjectSection() {
  const model = useViewModel(LayoutVM);
  const path = () =>
    model.repository?.path_with_namespace ?? `#${model.projectId}`;
  const account = () => {
    const settings = model.globals.stores.settings;
    return settings.connectionOptions.length > 1
      ? settings.connectionOptions.find(
          ({ id }) => id === settings.activeConnection?.id,
        )?.label
      : undefined;
  };
  return (
    <Show when={model.currentProjectSection} keyed>
      {([, label, Icon]) => (
        <span
          ref={keepVisible}
          class="workbench-tab min-w-0 max-w-[min(16rem,100cqw)] @max-[150px]:gap-1 gap-1.5 @max-[150px]:px-1 px-3"
          aria-current="page"
          title={[account(), path(), model.commitLabel ?? t(label)]
            .filter(Boolean)
            .join(' · ')}
        >
          <Show
            when={model.commitLabel}
            fallback={
              <Icon
                className="@max-[150px]:size-3.5 size-4 shrink-0 text-brand"
                aria-hidden="true"
              />
            }
          >
            <CodeCommit
              className="size-4 shrink-0 text-brand"
              aria-hidden="true"
            />
          </Show>
          <span class="workbench-tab-title truncate">
            {model.commitLabel ?? t(label)}
            <span class="@max-[210px]:sr-only">
              {` · ${path().split('/').at(-1)}`}
            </span>
          </span>
        </span>
      )}
    </Show>
  );
}
