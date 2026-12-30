import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { DeployKeysVM } from '../../model/vm';

export function KeyBranches(props: { id: number }) {
  const model = useViewModel(DeployKeysVM);
  const list = () => model.report?.branches?.[props.id];
  return (
    <Show when={list()?.length}>
      <p class="flex flex-wrap items-baseline gap-1 text-xs">
        <span class="text-fg-muted">{t('deployKeys.branches')}</span>
        <For each={list()}>
          {(name) => (
            <code dir="ltr" class="rounded bg-canvas-muted px-1">
              {name}
            </code>
          )}
        </For>
      </p>
    </Show>
  );
}
