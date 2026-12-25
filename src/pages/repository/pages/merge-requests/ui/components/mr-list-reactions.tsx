import { withPropsViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { requestReactions } from '@/entities/gitlab-merge-requests/model/reactions';
import { t } from '@/shared/lib/i18n';
import { MrListReactionsVM } from '../../model/mr-list-reactions';

export const MrListReactions = withPropsViewModel(
  MrListReactionsVM,
  ({ model }) => (
    <For each={requestReactions}>
      {({ name, emoji, label }) => (
        <Show when={model.counts[name] > 0}>
          <span
            class="inline-flex items-center gap-1 text-fg-muted text-xs tabular-nums"
            title={`${t(label)}: ${model.counts[name]}`}
          >
            <span class="sr-only">
              {t(label)}: {model.counts[name]}
            </span>
            <span aria-hidden="true">{emoji}</span>
            <span aria-hidden="true">{model.counts[name]}</span>
          </span>
        </Show>
      )}
    </For>
  ),
);
