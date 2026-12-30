import { useViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onCleanup,
  Show,
} from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ChevronDown, Layers, Magnifier } from '@/shared/lib/solid/icons';
import { settingsItems } from '../../model/navigation/fields';
import {
  actionItems,
  actionLabel,
  type Group,
  groups,
  type Item,
  searchItems,
  sectionItem,
  sectionLabel,
} from '../../model/navigation/items';
import { type Section, sectionFor } from '../../model/sections';
import { ResourceVM } from '../../model/vm';
import { NavigationItem } from './navigation-item';
import '../navigation.css';

export function ResourceNavigation(props: {
  select: (section: Section, target?: string) => void;
  pending: Section[];
}) {
  const model = useViewModel(ResourceVM);
  const [open, setOpen] = createSignal(false);
  const [query, setQuery] = createSignal('');
  const id = createUniqueId();
  let trigger!: HTMLButtonElement;
  let search!: HTMLInputElement;
  let nav!: HTMLElement;
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  createEffect(() => {
    if (!open()) return;
    const outside = (event: Event) => {
      if (!nav.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    onCleanup(() => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    });
  });
  const sections = createMemo(() =>
    (Object.keys(groups) as Group[])
      .map((group) => ({
        group,
        items: groups[group]
          .filter((key) => model.sections.includes(key))
          .map(sectionItem),
      }))
      .filter(({ items }) => items.length),
  );
  const danger = () =>
    model.choices
      .filter((action) => sectionFor(action) === 'danger')
      .map(actionLabel)
      .join(' · ');
  const results = createMemo(() => {
    const current = model.resource;
    if (!query().trim() || !current) return;
    const root = nav
      .closest('.resource-layout')
      ?.querySelector('[data-resource-settings]');
    return searchItems(query(), [
      ...model.sections.map(sectionItem),
      ...actionItems(current, model.access, model.choices, model.sections),
      ...settingsItems(root ?? null, model.sections),
    ]);
  });
  const choose = (item: Item) => {
    if (model.busy) return;
    const mobile = open();
    const filtered = !!query();
    close();
    if (mobile) trigger.focus({ preventScroll: true });
    if (model.panel !== item.section || item.target)
      props.select(item.section, item.target);
    if (!mobile && filtered && !item.target)
      queueMicrotask(() => {
        nav
          .querySelector<HTMLButtonElement>(`[data-section="${item.section}"]`)
          ?.focus();
      });
  };
  const moveFocus = (event: KeyboardEvent) => {
    const items = [
      search,
      ...nav.querySelectorAll<HTMLButtonElement>('[data-section]'),
    ];
    if (
      !(
        event.target instanceof HTMLButtonElement ||
        event.target instanceof HTMLInputElement
      )
    )
      return;
    const index = items.indexOf(event.target);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : index + (event.key === 'ArrowDown' ? 1 : -1);
    items[(next + items.length) % items.length]?.focus();
  };
  const keydown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && event.target === search)
      event.preventDefault();
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey)
      return;
    if (event.key === 'Escape' && (query() || open())) {
      event.preventDefault();
      event.stopPropagation();
      if (query()) {
        setQuery('');
        search.focus();
      } else {
        close();
        trigger.focus();
      }
      return;
    }
    if (event.key === 'Enter' && event.target === search) {
      const item = results()?.[0];
      if (item) choose(item);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    if (
      event.target === search &&
      (event.key === 'Home' || event.key === 'End')
    )
      return;
    event.preventDefault();
    if (event.target === trigger) {
      if (model.busy) return;
      setOpen(true);
      search.focus();
      return;
    }
    moveFocus(event);
  };
  return (
    <nav
      aria-label={t('settings.settingsSections')}
      ref={nav}
      class="resource-nav"
      onKeyDown={keydown}
    >
      <button
        type="button"
        class="gh-btn resource-nav-trigger"
        ref={trigger}
        aria-disabled={model.busy}
        aria-expanded={open()}
        aria-controls={id}
        aria-label={`${t('settings.settingsSections')} · ${sectionLabel(model.section)}`}
        onClick={() => {
          if (!model.busy) open() ? close() : setOpen(true);
        }}
      >
        <Layers aria-hidden="true" />
        <span>{sectionLabel(model.section)}</span>
        {props.pending.includes(model.section) && (
          <span class="resource-nav-dot" />
        )}
        <ChevronDown className="ms-auto" aria-hidden="true" />
      </button>
      <div
        class="resource-nav-panel"
        id={id}
        classList={{ 'resource-nav-open': open() }}
      >
        <label class="resource-nav-search">
          <Magnifier aria-hidden="true" />
          <input
            type="search"
            ref={search}
            class="gh-input"
            placeholder={t('resourceNav.search')}
            aria-label={t('resourceNav.search')}
            disabled={model.busy}
            autocomplete="off"
            spellcheck={false}
            value={query()}
            onInput={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
        <Show
          when={results()}
          fallback={
            <>
              <div class="resource-nav-list">
                <For each={sections()}>
                  {({ group, items }) => (
                    <div class="resource-nav-group">
                      <Show when={model.sections.length > 6}>
                        <p>{t(`resourceNav.${group}`)}</p>
                      </Show>
                      <For each={items}>
                        {(item) => (
                          <NavigationItem
                            item={item}
                            pending={props.pending.includes(item.section)}
                            select={choose}
                          />
                        )}
                      </For>
                    </div>
                  )}
                </For>
              </div>
              <Show when={model.sections.includes('danger')}>
                <div class="resource-nav-bottom">
                  <NavigationItem
                    item={sectionItem('danger')}
                    detail={danger()}
                    select={choose}
                  />
                </div>
              </Show>
            </>
          }
        >
          {(matches) => (
            <div class="resource-nav-list" data-resource-results>
              <For
                each={matches()}
                fallback={
                  <p class="gh-hint p-2" role="status">
                    {t('management.noResults')}
                  </p>
                }
              >
                {(item) => (
                  <NavigationItem
                    item={item}
                    detail={
                      item.target ? sectionLabel(item.section) : undefined
                    }
                    pending={props.pending.includes(item.section)}
                    select={choose}
                  />
                )}
              </For>
            </div>
          )}
        </Show>
      </div>
    </nav>
  );
}
