import { CodePullRequest, Xmark } from '@gravity-ui/icons';
import type { ReactNode, Ref } from 'react';
import { t } from '@/shared/lib/i18n';

export function WorkbenchItemTab({
  label,
  title,
  account,
  current,
  notice,
  targetRef,
  closeRef,
  closeKeyShortcuts,
  avatar,
  icon = <CodePullRequest className="size-4 text-brand" aria-hidden />,
  onSelect,
  onClose,
  onOpenMenu,
  menuExpanded,
}: {
  label: string;
  title: string;
  account?: string;
  current: boolean;
  notice?: string;
  targetRef?: Ref<HTMLButtonElement>;
  closeRef?: Ref<HTMLButtonElement>;
  closeKeyShortcuts: string;
  avatar?: ReactNode;
  icon?: ReactNode;
  onSelect: () => void;
  onClose: (element: HTMLElement) => void;
  onOpenMenu?: (trigger: HTMLButtonElement, x: number, y: number) => void;
  menuExpanded?: boolean;
}) {
  return (
    <div
      className="workbench-tab workbench-item-tab"
      data-current={current}
      onContextMenu={(event) => {
        if (!onOpenMenu) return;
        const trigger = event.currentTarget.querySelector<HTMLButtonElement>(
          '.workbench-tab-target',
        );
        if (!trigger) return;
        event.preventDefault();
        onOpenMenu(trigger, event.clientX, event.clientY);
      }}
      onMouseDown={(event) => {
        if (event.button === 1) event.preventDefault();
      }}
      onAuxClick={(event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        onClose(event.currentTarget);
      }}
    >
      <button
        ref={targetRef}
        type="button"
        title={label}
        aria-current={current ? 'page' : undefined}
        aria-haspopup={onOpenMenu ? 'menu' : undefined}
        aria-expanded={onOpenMenu ? Boolean(menuExpanded) : undefined}
        className="workbench-tab-target"
        onClick={onSelect}
        onKeyDown={(event) => {
          if (
            !onOpenMenu ||
            (event.key !== 'ContextMenu' &&
              !(event.shiftKey && event.key === 'F10'))
          )
            return;
          event.preventDefault();
          const trigger = event.currentTarget;
          const bounds = trigger.getBoundingClientRect();
          onOpenMenu(trigger, bounds.left, bounds.bottom);
        }}
      >
        {notice && (
          <span
            className="workbench-tab-notice size-2 shrink-0 rounded-full bg-accent-blue"
            title={notice}
          >
            <span className="sr-only">{notice}</span>
          </span>
        )}
        {icon}
        {avatar}
        <span className="workbench-tab-text">
          <span className="workbench-tab-title truncate">{title}</span>
          {account && (
            <span className="workbench-tab-account max-w-24 truncate text-fg-muted text-xs">
              {account}
            </span>
          )}
        </span>
      </button>
      <button
        ref={closeRef}
        type="button"
        className="workbench-tab-close"
        aria-label={t('navigation.close', { v1: label })}
        aria-keyshortcuts={current ? closeKeyShortcuts : undefined}
        title={t('navigation.closeItem')}
        onClick={(event) => onClose(event.currentTarget)}
      >
        <Xmark className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
