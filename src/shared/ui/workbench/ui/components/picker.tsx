import { ChevronDown, Layers, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useId } from 'react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import type { WorkbenchPickerModel } from '../../model/picker';
import './picker.css';

export const WorkbenchPicker = observer(function WorkbenchPicker({
  model,
  count,
  renderTree,
}: {
  model: WorkbenchPickerModel;
  count: number;
  renderTree: (close: () => void) => ReactNode;
}) {
  const navigationId = useId();
  const {
    expanded: isExpanded,
    isMobile,
    root,
    trigger,
    navigation,
    setExpanded,
    openAndFocus,
    closeAndFocus,
  } = model;
  if (!count) return null;
  return (
    <aside
      ref={root}
      aria-label={t('navigation.workspace')}
      data-expanded={isExpanded}
      data-mobile={isMobile || undefined}
      className="workbench-picker"
      onPointerEnter={(event) => {
        if (!isMobile && event.pointerType === 'mouse') {
          setExpanded(true);
        }
      }}
      onPointerLeave={(event) => {
        if (
          !isMobile &&
          event.pointerType === 'mouse' &&
          !event.currentTarget.querySelector('nav :focus-visible')
        ) {
          setExpanded(false);
        }
      }}
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget) &&
          (!isMobile || event.relatedTarget)
        ) {
          setExpanded(false);
        }
      }}
    >
      <button
        ref={trigger}
        className={cn(
          'workbench-picker-button',
          isExpanded && 'rounded-b-none border-b-transparent',
        )}
        type="button"
        aria-expanded={isExpanded}
        aria-controls={isExpanded || isMobile ? navigationId : undefined}
        aria-label={t('navigation.workspace')}
        aria-keyshortcuts={model.keyShortcut}
        title={`${t('navigation.workspace')} (${model.shortcutHint})`}
        onClick={(event) => {
          if (isMobile || event.detail === 0) openAndFocus();
          else setExpanded(true);
        }}
      >
        <Layers className="size-3.5 text-fg-muted" aria-hidden="true" />
        <span className="workbench-picker-label">
          {t('navigation.workspace')}
        </span>
        <span
          aria-hidden
          className="rounded-md bg-[var(--glass-selected)] px-1.5 text-[11px] text-[var(--glass-accent)]"
        >
          {count}
        </span>
        <ChevronDown
          className={cn(
            'size-3 text-fg-muted motion-safe:transition-transform',
            isExpanded && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {isMobile && (
        <button
          type="button"
          className="workspace-drawer-backdrop"
          tabIndex={-1}
          aria-hidden="true"
          onClick={closeAndFocus}
        />
      )}
      {(isExpanded || isMobile) && (
        <nav
          ref={isExpanded ? navigation : undefined}
          id={navigationId}
          tabIndex={-1}
          aria-hidden={!isExpanded || undefined}
          aria-label={t('navigation.navigationTree')}
          className={cn(
            'workbench-picker-panel glass-overlay flex flex-col gap-3 overflow-y-auto overflow-x-hidden overscroll-contain p-3',
            !isMobile &&
              'absolute top-full left-0 -mt-px max-h-[min(55dvh,24rem)] w-[26rem] max-w-[calc(100vw-3rem)] origin-top-left rounded-2xl rounded-tl-none motion-safe:starting:scale-y-95 motion-safe:starting:opacity-0 motion-safe:transition-[opacity,scale] motion-safe:duration-150',
          )}
        >
          {isMobile && (
            <div className="workspace-drawer-heading">
              <span className="font-semibold text-sm">
                {t('navigation.workspace')}
              </span>
              <button
                type="button"
                className="glass-control grid size-11 cursor-pointer place-items-center rounded-md"
                aria-label={t('common.close')}
                onClick={closeAndFocus}
              >
                <Xmark className="size-4" aria-hidden />
              </button>
            </div>
          )}
          {renderTree(closeAndFocus)}
        </nav>
      )}
    </aside>
  );
});
