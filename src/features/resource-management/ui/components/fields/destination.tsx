import { useViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createSignal,
  createUniqueId,
  For,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import {
  canCreateTopLevel,
  type Destination,
  destinationId,
  findDestinations,
  requiresParent,
} from '@/shared/api/gitlab/endpoints/projects/destinations/api';
import { t } from '@/shared/lib/i18n';
import { Check, Magnifier } from '@/shared/lib/solid/icons';
import { ResourceVM } from '../../../model/vm';

export function DestinationPicker(props: { group: boolean }) {
  const model = useViewModel(ResourceVM);
  const { connection } = model.payload;
  const transfer = model.action === 'transfer' ? model.resource : undefined;
  const webOnly = model.action === 'createGroup' && requiresParent(connection);
  const required = !!transfer || webOnly;
  const selected = () => {
    const item = model.destination;
    return item && item !== 'top' ? item : undefined;
  };
  const [text, setText] = createSignal(selected()?.full_path ?? '');
  const [matches, setMatches] = createSignal<Destination[]>([]);
  const listId = createUniqueId();
  const [active, setActive] = createSignal(-1);
  const [page, setPage] = createSignal(1);
  const [more, setMore] = createSignal(false);
  const [canPromote, setCanPromote] = createSignal(false);
  const [status, setStatus] = createSignal('');
  const pick = (item: Destination) => {
    model.choose(item);
    setText(item.full_path);
  };
  const selectMatch = (results: Destination[]) => {
    const value = text()
      .trim()
      .replace(/^\/+|\/+$/g, '');
    const id = destinationId(value);
    const exact = results.filter((item) =>
      id
        ? item.id === id
        : item.full_path.toLowerCase() === value.toLowerCase(),
    );
    const item =
      results[active()] ?? (exact.length === 1 ? exact[0] : undefined);
    if (item) pick(item);
    else if (results.length) setStatus(t('management.chooseDestination'));
  };
  const promote = () => model.destination === 'top';
  onMount(() => {
    if (
      transfer?.kind !== 'groups' ||
      !transfer.parent_id ||
      !transfer.fullPath.includes('/') ||
      model.access.transfer !== true
    )
      return;
    const controller = new AbortController();
    void canCreateTopLevel(connection, controller.signal)
      .then((allowed) => {
        if (!controller.signal.aborted) setCanPromote(allowed);
      })
      .catch(() => setCanPromote(false));
    onCleanup(() => controller.abort());
  });
  createEffect(() => {
    const search = text().trim();
    const currentPage = page();
    if (currentPage === 1 || !search || model.destination) setMatches([]);
    setActive(-1);
    setStatus('');
    setMore(false);
    if (!search || model.destination) return;
    const controller = new AbortController();
    const { signal } = controller;
    setStatus(t('common.loading'));
    const timer = setTimeout(
      async () => {
        try {
          const result = await findDestinations(
            connection,
            props.group,
            transfer,
            search,
            signal,
            currentPage,
          );
          if (signal.aborted) return;
          const all = setMatches((items) => {
            const unique = new Map(items.map((item) => [item.id, item]));
            for (const item of result.items) unique.set(item.id, item);
            return [...unique.values()];
          });
          setMore(result.more);
          setStatus(
            all.length || result.more
              ? t('management.chooseDestination')
              : t('management.noResults'),
          );
        } catch (error) {
          if (!signal.aborted)
            setStatus(error instanceof Error ? error.message : String(error));
        }
      },
      currentPage === 1 ? 250 : 0,
    );
    onCleanup(() => {
      clearTimeout(timer);
      controller.abort();
    });
  });
  const label = () =>
    t(props.group ? 'management.parent' : 'management.namespace');
  return (
    <div class="grid min-w-0 gap-1.5">
      <Show when={canPromote()}>
        <label class="resource-check">
          <input
            type="checkbox"
            name="promote"
            checked={promote()}
            onChange={(event) => {
              model.choose(event.currentTarget.checked ? 'top' : null);
              setText('');
              setPage(1);
            }}
          />
          {t('management.promote')}
        </label>
      </Show>
      <label class="gh-field" hidden={promote()}>
        {label()}
        <span class="resource-destination">
          <Magnifier aria-hidden="true" />
          <input
            class="gh-input"
            role="combobox"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-expanded={!!matches().length}
            aria-activedescendant={
              active() < 0 ? undefined : `${listId}-${active()}`
            }
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            disabled={promote()}
            required={required && !promote()}
            value={text()}
            placeholder={
              required
                ? t('management.destinationPlaceholder')
                : t(props.group ? 'management.top' : 'management.personal')
            }
            onInput={(event) => {
              const value = event.currentTarget.value;
              model.choose(required || value.trim() ? null : undefined);
              setPage(1);
              setText(value);
            }}
            onKeyDown={(event) => {
              if (event.isComposing) return;
              const results = matches();
              if (event.key === 'Enter' && !selected() && text().trim()) {
                event.preventDefault();
                selectMatch(results);
                return;
              }
              if (!results.length) return;
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                setMatches([]);
                setActive(-1);
                setMore(false);
                setStatus('');
              } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const position =
                  active() === -1
                    ? event.key === 'ArrowDown'
                      ? 0
                      : results.length - 1
                    : (active() +
                        results.length +
                        (event.key === 'ArrowDown' ? 1 : -1)) %
                      results.length;
                setActive(position);
                document
                  .getElementById(`${listId}-${position}`)
                  ?.scrollIntoView({ block: 'nearest' });
              }
            }}
          />
        </span>
      </label>
      <input
        type="hidden"
        name="target"
        value={selected()?.id ?? (model.destination === null ? 'invalid' : '')}
      />
      <Show when={selected()}>
        {(item) => (
          <p class="gh-hint flex min-w-0 items-start gap-1">
            <Check aria-hidden="true" className="shrink-0 text-brand-ink" />
            <span class="break-all">
              {item().full_path} · #{item().id}
            </span>
          </p>
        )}
      </Show>
      <Show when={webOnly && !selected()}>
        <a
          class="gh-hint text-brand-ink underline"
          href="https://gitlab.com/groups/new"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('management.createTopLevelWeb')}
        </a>
      </Show>
      <Show when={status()}>
        <p role="status" class="gh-hint">
          {status()}
        </p>
      </Show>
      <div
        class="resource-destinations"
        id={listId}
        role="listbox"
        aria-label={label()}
        hidden={!matches().length}
      >
        <For each={matches()}>
          {(item, index) => (
            <button
              type="button"
              role="option"
              aria-selected={active() === index()}
              id={`${listId}-${index()}`}
              onClick={() => pick(item)}
            >
              <span class="min-w-0 break-all">{item.full_path}</span>
              <span class="gh-hint shrink-0">#{item.id}</span>
            </button>
          )}
        </For>
      </div>
      <Show when={more()}>
        <button
          type="button"
          class="gh-btn gh-btn-sm justify-self-start"
          onClick={() => setPage((page) => page + 1)}
        >
          {t('home.showMore')}
        </button>
      </Show>
    </div>
  );
}
