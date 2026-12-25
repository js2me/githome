import { type Component, For, Show } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';
import type { IconProps } from '@/shared/ui/svg-icon/ui';

function countLabel(count?: number) {
  return count !== undefined && (count > 9 ? '9+' : String(count));
}

export const WorkbenchProjectSidebar = <T extends string>(props: {
  sections: readonly (readonly [
    T,
    MessageKey,
    Component<IconProps>,
    () => void,
  ])[];
  isCurrent: (id: T) => boolean;
  hrefFor: (id: T) => string | undefined;
  countFor?: (id: T) => number | undefined;
}) => {
  return (
    <div class="workbench-sidebar">
      <nav
        aria-label={t('repository.projectSections')}
        class="workbench-sections"
      >
        <For each={props.sections}>
          {([id, label, Icon, open]) => (
            <button
              type="button"
              title={t(label)}
              aria-current={props.isCurrent(id) ? 'page' : undefined}
              data-workspace-href={props.hrefFor(id)}
              onClick={open}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span class="workbench-section-label">{t(label)}</span>
              <Show when={countLabel(props.countFor?.(id))}>
                {(label) => (
                  <span class="workbench-section-count">{label()}</span>
                )}
              </Show>
            </button>
          )}
        </For>
      </nav>
    </div>
  );
};
