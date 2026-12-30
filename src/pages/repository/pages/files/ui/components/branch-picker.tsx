import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createSignal, createUniqueId, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  Check,
  ChevronDown,
  CodeFork,
  Lock,
  Magnifier,
} from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import {
  matchingBranches,
  preferredBranchIndex,
} from '../../model/remote/branches';
import { FilesPageVM } from '../../model/vm';

export const BranchPicker = () => {
  const model = useViewModel(FilesPageVM);
  const id = createUniqueId();
  const [search, setSearch] = createSignal('');
  const [cursor, setCursor] = createSignal(0);
  const options = createMemo(() =>
    matchingBranches(model.branchOptions, search()),
  );
  const position = () => Math.min(cursor(), options().length - 1);
  let trigger: HTMLButtonElement;
  const closeOnExit = (event: FocusEvent) => {
    const next = event.relatedTarget;
    const panel =
      event.target instanceof HTMLElement &&
      event.target.closest('[role="dialog"]');
    if (
      panel &&
      next instanceof Node &&
      next !== trigger &&
      !panel.contains(next)
    )
      model.closeBranchPicker();
  };
  const select = (name: string) => {
    model.selectBranch(name);
    trigger.focus({ preventScroll: true });
  };
  const focus = (input: HTMLInputElement | null) => {
    if (!input) return;
    setSearch('');
    setCursor(
      Math.max(
        0,
        options().findIndex((branch) => branch.name === model.branchRef),
      ),
    );
    queueMicrotask(() => {
      input.focus({ preventScroll: true });
      document
        .getElementById(`${id}-${position()}`)
        ?.scrollIntoView({ block: 'nearest' });
    });
  };
  return (
    <Popup
      isOpen={model.isBranchPickerOpen}
      onClose={model.closeBranchPicker}
      className="inline-flex min-w-0"
    >
      <Popup.Trigger>
        {(ref) => (
          <button
            type="button"
            ref={(element) => {
              trigger = element;
              bindElement(element, () => ref);
            }}
            class="gh-btn repository-branch-trigger"
            title={model.branchRef ?? t('files.branch')}
            aria-expanded={model.isBranchPickerOpen}
            aria-haspopup="dialog"
            onClick={model.toggleBranchPicker}
          >
            <CodeFork aria-hidden="true" />
            <span class="truncate font-mono">
              {model.branchRef ?? t('files.branch')}
            </span>
            <ChevronDown aria-hidden="true" />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        ariaLabel={t('files.branches')}
        className="flex w-[22rem] flex-col gap-1 overflow-auto p-2! [--popup-max-height:23rem]"
        floating
      >
        <div class="relative">
          <Magnifier
            className="absolute start-2.5 top-2.5 text-fg-muted"
            aria-hidden="true"
          />
          <input
            class="gh-input ps-8!"
            type="search"
            role="combobox"
            aria-label={t('files.filter')}
            aria-expanded="true"
            aria-controls={id}
            aria-activedescendant={
              position() >= 0 ? `${id}-${position()}` : undefined
            }
            placeholder={t('files.filter')}
            ref={(element) => bindElement(element, () => focus)}
            value={search()}
            onFocusOut={closeOnExit}
            onInput={(event) => {
              setSearch(event.currentTarget.value);
              setCursor(preferredBranchIndex(options(), search()));
            }}
            onKeyDown={(event) => {
              const matches = options();
              if (event.isComposing || !matches.length) return;
              if (event.key === 'Enter') {
                event.preventDefault();
                select(matches[position()].name);
              } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                event.preventDefault();
                setCursor(
                  (position() +
                    matches.length +
                    (event.key === 'ArrowUp' ? -1 : 1)) %
                    matches.length,
                );
                document
                  .getElementById(`${id}-${position()}`)
                  ?.scrollIntoView({ block: 'nearest' });
              }
            }}
          />
        </div>
        <Show when={model.isBranchesLoading}>
          <p class="gh-hint p-2" role="status">
            {t('files.loadingBranches')}
          </p>
        </Show>
        <Show when={model.branchesStatus}>
          {(status) => (
            <button
              type="button"
              class="gh-btn gh-btn-quiet"
              onFocusOut={closeOnExit}
              onClick={(event) => {
                event.currentTarget
                  .closest('[role="dialog"]')
                  ?.querySelector('input')
                  ?.focus();
                void model.branchesQuery.refetch();
              }}
            >
              {status().message} · {t('common.retry')}
            </button>
          )}
        </Show>
        <div
          class="min-h-0 overflow-y-auto overscroll-contain"
          role="listbox"
          aria-label={t('files.branches')}
          id={id}
        >
          <For
            each={options()}
            fallback={
              !model.isBranchesLoading &&
              !model.branchesStatus && (
                <p class="gh-hint p-2">{t('files.noBranchesFound')}</p>
              )
            }
          >
            {(branch, index) => (
              <button
                type="button"
                role="option"
                tabIndex={-1}
                id={`${id}-${index()}`}
                aria-selected={model.branchRef === branch.name}
                data-focused={position() === index()}
                title={branch.name}
                class="repository-branch-option"
                onClick={() => select(branch.name)}
              >
                <span class="size-4 shrink-0">
                  {model.branchRef === branch.name && (
                    <Check aria-hidden="true" />
                  )}
                </span>
                <span class="min-w-0 flex-1 truncate font-mono">
                  {branch.name}
                </span>
                {branch.protected && (
                  <Lock
                    aria-label={t('files.protected')}
                    className="size-3.5 text-fg-muted"
                  />
                )}
                {branch.default && (
                  <span class="gh-hint">{t('files.default')}</span>
                )}
              </button>
            )}
          </For>
        </div>
      </Popup.Panel>
    </Popup>
  );
};
