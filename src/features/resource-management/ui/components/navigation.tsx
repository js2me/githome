import { useViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createSignal,
  createUniqueId,
  For,
  onCleanup,
} from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  BranchesDown,
  ChevronDown,
  CodeMerge,
  Files,
  Gear,
  Layers,
  Lock,
  Picture,
  ShieldCheck,
  Sliders,
  TriangleExclamation,
} from '@/shared/lib/solid/icons';
import type { Section } from '../../model/sections';
import { ResourceVM } from '../../model/vm';

const icons = {
  edit: Gear,
  avatar: Picture,
  branchDefaults: BranchesDown,
  groupProtection: ShieldCheck,
  merge: CodeMerge,
  access: Lock,
  automation: Sliders,
  templates: Files,
  actions: Layers,
  export: ArrowDownToLine,
  mirrors: ArrowUpToLine,
  pull: ArrowDownToLine,
  danger: TriangleExclamation,
};
export function ResourceNavigation(props: {
  select: (section: Section) => void;
}) {
  const model = useViewModel(ResourceVM);
  const [open, setOpen] = createSignal(false);
  const id = createUniqueId();
  let trigger!: HTMLButtonElement;
  let nav!: HTMLElement;
  createEffect(() => {
    if (!open()) return;
    const outside = (event: Event) => {
      if (!nav.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    onCleanup(() => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    });
  });
  const label = (section: Section) =>
    t(
      section === 'edit'
        ? 'management.general'
        : section === 'actions'
          ? 'common.actions'
          : section === 'merge'
            ? 'common.mergeRequests'
            : `management.${section}`,
    );
  return (
    <nav
      aria-label={t('settings.settingsSections')}
      ref={nav}
      class="resource-nav"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open()) return;
        event.preventDefault();
        setOpen(false);
        trigger.focus();
      }}
    >
      <button
        type="button"
        class="gh-btn resource-nav-trigger"
        ref={trigger}
        aria-disabled={model.busy}
        aria-expanded={open()}
        aria-controls={id}
        onClick={() => !model.busy && setOpen(!open())}
      >
        {label(model.section)}
        <ChevronDown aria-hidden="true" />
      </button>
      <div
        class="resource-nav-list"
        id={id}
        classList={{ 'resource-nav-open': open() }}
      >
        <For each={model.sections}>
          {(section) => {
            const Icon = icons[section];
            return (
              <button
                type="button"
                class="resource-nav-item"
                data-section={section}
                aria-current={section === model.section ? 'page' : undefined}
                aria-disabled={model.busy}
                onClick={() => {
                  if (model.busy) return;
                  if (open()) {
                    setOpen(false);
                    trigger.focus();
                  }
                  if (model.panel !== section) props.select(section);
                }}
              >
                <Icon aria-hidden="true" />
                {label(section)}
              </button>
            );
          }}
        </For>
      </div>
    </nav>
  );
}
