import { ChevronDown, Layers } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useId } from 'react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import type { WorkbenchPickerModel } from '../../model/picker';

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
      className="workbench-picker"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') {
          setExpanded(true);
        }
      }}
      onPointerLeave={(event) => {
        if (
          event.pointerType === 'mouse' &&
          !event.currentTarget.querySelector('nav :focus-visible')
        ) {
          setExpanded(false);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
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
        aria-controls={isExpanded ? navigationId : undefined}
        aria-label={t('navigation.workspace')}
        aria-keyshortcuts={model.keyShortcut}
        title={`${t('navigation.workspace')} (${model.shortcutHint})`}
        onClick={(event) => {
          if (event.detail === 0) openAndFocus();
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

      {isExpanded && (
        <nav
          ref={navigation}
          id={navigationId}
          tabIndex={-1}
          aria-label={t('navigation.navigationTree')}
          className="glass-overlay absolute top-full left-0 -mt-px flex max-h-[min(55dvh,24rem)] w-[26rem] max-w-[calc(100vw-3rem)] origin-top-left flex-col gap-3 overflow-y-auto overflow-x-hidden overscroll-contain rounded-2xl rounded-tl-none p-3 motion-safe:starting:scale-y-95 motion-safe:starting:opacity-0 motion-safe:transition-[opacity,scale] motion-safe:duration-150"
        >
          {renderTree(closeAndFocus)}
        </nav>
      )}
    </aside>
  );
});
