import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, createSignal, For, onCleanup, Show } from 'solid-js';
import {
  type Destination,
  findDestinations,
} from '@/shared/api/gitlab/endpoints/projects/management';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../model/vm';

export function DestinationPicker(props: { group: boolean }) {
  const model = useViewModel(ResourceVM);
  const opening = model.action === 'openGroup';
  const required = model.action === 'transfer' || opening;
  const current =
    !required && model.resource?.kind === 'groups' ? model.resource : undefined;
  const [text, setText] = createSignal(current?.fullPath ?? '');
  const [chosen, setChosen] = createSignal(current?.id);
  const [matches, setMatches] = createSignal<Destination[]>([]);
  const [status, setStatus] = createSignal('');
  const id = () =>
    chosen() ?? (/^\d+$/.test(text().trim()) ? Number(text()) : undefined);
  createEffect(() => {
    const search = text().trim();
    setMatches([]);
    setStatus('');
    if (!search || id()) return;
    const controller = new AbortController();
    const { signal } = controller;
    setStatus(t('common.loading'));
    const timer = setTimeout(async () => {
      try {
        const result = await findDestinations(
          model.payload.connection,
          props.group,
          search,
          signal,
        );
        if (signal.aborted) return;
        setMatches(result);
        setStatus(result.length ? '' : t('management.noResults'));
      } catch (error) {
        if (!signal.aborted)
          setStatus(error instanceof Error ? error.message : String(error));
      }
    }, 250);
    onCleanup(() => {
      clearTimeout(timer);
      controller.abort();
    });
  });
  return (
    <div class="grid gap-1">
      <label class="grid gap-1">
        {t(
          opening
            ? 'management.groupSearch'
            : props.group
              ? 'management.parent'
              : 'management.namespace',
        )}
        <input
          class="glass-input min-w-0 rounded-lg px-3 py-2"
          autocomplete="off"
          required={required}
          value={text()}
          placeholder={
            required
              ? ''
              : t(props.group ? 'management.top' : 'management.personal')
          }
          onInput={(event) => {
            setChosen(undefined);
            setText(event.currentTarget.value);
          }}
        />
      </label>
      <input
        type="hidden"
        name="target"
        value={id() ?? (text().trim() ? 'invalid' : '')}
      />
      <Show when={chosen()}>
        <span class="text-fg-muted text-xs">#{chosen()}</span>
      </Show>
      <Show when={status()}>
        <p role="status" class="text-fg-muted text-xs">
          {status()}
        </p>
      </Show>
      <Show when={matches().length}>
        <div class="grid max-h-36 gap-1 overflow-auto">
          <For each={matches()}>
            {(item) => (
              <button
                type="button"
                class="glass-control rounded-md px-2 py-1 text-start text-xs"
                onClick={() => {
                  setChosen(item.id);
                  setText(item.full_path);
                }}
              >
                {item.full_path} · #{item.id}
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
