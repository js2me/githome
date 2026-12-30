import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  BranchesDown,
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
import type { Item } from '../../model/navigation/items';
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

export function NavigationItem(props: {
  item: Item;
  detail?: string;
  pending?: boolean;
  select: (item: Item) => void;
}) {
  const model = useViewModel(ResourceVM);
  const Icon = icons[props.item.section];
  return (
    <button
      type="button"
      class="resource-nav-item"
      data-section={props.item.section}
      data-setting-result={props.item.target ? props.item.id : undefined}
      aria-current={
        !props.item.target && props.item.section === model.section
          ? 'page'
          : undefined
      }
      aria-disabled={model.busy}
      onClick={() => props.select(props.item)}
    >
      <Icon aria-hidden="true" />
      <span class="resource-nav-label">
        {props.item.label}
        <Show when={props.detail}>
          <span class="gh-hint">{props.detail}</span>
        </Show>
      </span>
      {props.pending && (
        <span
          class="resource-nav-dot"
          data-unsaved
          title={t('resourceNav.changed')}
        >
          <span class="sr-only">{t('resourceNav.changed')}</span>
        </span>
      )}
    </button>
  );
}
