import { createUniqueId, type JSX } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronDown, Layers } from '@/shared/lib/solid/icons';
import type { WorkbenchPickerModel } from '../../model/picker';
import { MobilePicker } from './mobile-picker';
import './picker.css';
export const WorkbenchPicker = function WorkbenchPicker(_props: {
  model: WorkbenchPickerModel;
  count: number;
  renderTree: (close: () => void) => JSX.Element;
}) {
  const model = _props.model;
  const navigationId = createUniqueId();
  return (
    <>
      {(() => {
        if (!_props.count) return null;
        return (
          <aside
            ref={(element) => bindElement(element, () => model.root)}
            aria-label={t('navigation.workspace')}
            data-expanded={model.expanded}
            data-mobile={model.isMobile || undefined}
            class="workbench-picker"
            onPointerEnter={(event) => {
              if (!model.isMobile && event.pointerType === 'mouse') {
                model.setExpanded(true);
              }
            }}
            onPointerLeave={(event) => {
              if (
                !model.isMobile &&
                event.pointerType === 'mouse' &&
                !event.currentTarget.querySelector('nav :focus-visible')
              ) {
                model.setExpanded(false);
              }
            }}
            onFocusOut={(event) => {
              if (
                !event.currentTarget.contains(
                  event.relatedTarget instanceof Node
                    ? event.relatedTarget
                    : null,
                ) &&
                (!model.isMobile || event.relatedTarget)
              ) {
                model.setExpanded(false);
              }
            }}
          >
            <button
              ref={(element) => bindElement(element, () => model.trigger)}
              class={cn(
                'workbench-picker-button',
                model.expanded && 'rounded-b-none border-b-transparent',
              )}
              type="button"
              aria-expanded={model.expanded}
              aria-controls={
                model.expanded || model.isMobile ? navigationId : undefined
              }
              aria-label={t('navigation.workspace')}
              aria-keyshortcuts={model.keyShortcut}
              title={`${t('navigation.workspace')} (${model.shortcutHint})`}
              onClick={(event) => {
                if (model.isMobile || event.detail === 0) model.openAndFocus();
                else model.setExpanded(true);
              }}
            >
              <Layers className="size-3.5 text-fg-muted" aria-hidden="true" />
              <span class="workbench-picker-label">
                {t('navigation.workspace')}
              </span>
              <span
                aria-hidden="true"
                class="rounded-md bg-[var(--glass-selected)] px-1.5 text-[11px] text-[var(--glass-accent)]"
              >
                {_props.count}
              </span>
              {!model.isMobile && (
                <ChevronDown
                  className={cn(
                    'size-3 text-fg-muted motion-safe:transition-transform',
                    model.expanded && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              )}
            </button>

            {model.isMobile && (
              <button
                type="button"
                class="workspace-drawer-backdrop"
                tabIndex={-1}
                aria-hidden="true"
                onClick={model.closeAndFocus}
              />
            )}
            {(model.expanded || model.isMobile) && (
              <nav
                ref={(element) =>
                  bindElement(element, () =>
                    model.expanded ? model.navigation : undefined,
                  )
                }
                id={navigationId}
                style={model.keyboardLayout}
                tabIndex={-1}
                onTransitionEnd={(event) => {
                  if (
                    event.target === event.currentTarget &&
                    event.propertyName === 'transform'
                  ) {
                    model.finishTransition(event.currentTarget);
                  }
                }}
                aria-hidden={!model.expanded || undefined}
                aria-label={t('navigation.navigationTree')}
                class={cn(
                  'workbench-picker-panel glass-overlay flex flex-col overscroll-contain',
                  !model.isMobile &&
                    'absolute top-full left-0 -mt-px max-h-[min(55dvh,24rem)] w-[26rem] max-w-[calc(100vw-3rem)] origin-top-left gap-3 overflow-y-auto overflow-x-hidden rounded-2xl rounded-tl-none p-3 motion-safe:starting:scale-y-95 motion-safe:starting:opacity-0 motion-safe:transition-[opacity,scale] motion-safe:duration-150',
                )}
              >
                {model.isMobile ? (
                  <MobilePicker model={model} count={_props.count}>
                    {_props.renderTree(model.closeAndFocus)}
                  </MobilePicker>
                ) : (
                  _props.renderTree(model.closeAndFocus)
                )}
              </nav>
            )}
          </aside>
        );
      })()}
    </>
  );
};
