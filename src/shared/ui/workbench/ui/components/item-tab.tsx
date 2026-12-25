import type { JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement, type ElementRef } from '@/shared/lib/solid/dom';
import { CodePullRequest, Xmark } from '@/shared/lib/solid/icons';
export function WorkbenchItemTab(props: {
  label: string;
  title: string;
  account?: string;
  current: boolean;
  notice?: string;
  targetRef?: ElementRef<HTMLButtonElement>;
  closeRef?: ElementRef<HTMLButtonElement>;
  closeKeyShortcuts: string;
  avatar?: JSX.Element;
  icon?: JSX.Element;
  onSelect: () => void;
  onClose: (element: HTMLElement) => void;
  onOpenMenu?: (trigger: HTMLButtonElement, x: number, y: number) => void;
  menuExpanded?: boolean;
}) {
  return (
    <div
      class="workbench-tab workbench-item-tab"
      data-current={props.current}
      onContextMenu={(event) => {
        if (!props.onOpenMenu) return;
        const trigger = event.currentTarget.querySelector<HTMLButtonElement>(
          '.workbench-tab-target',
        );
        if (!trigger) return;
        event.preventDefault();
        props.onOpenMenu(trigger, event.clientX, event.clientY);
      }}
      onMouseDown={(event) => {
        if (event.button === 1) event.preventDefault();
      }}
      onAuxClick={(event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        props.onClose(event.currentTarget);
      }}
    >
      <button
        ref={(element) => bindElement(element, () => props.targetRef)}
        type="button"
        title={props.label}
        aria-current={props.current ? 'page' : undefined}
        aria-haspopup={props.onOpenMenu ? 'menu' : undefined}
        aria-expanded={
          props.onOpenMenu ? Boolean(props.menuExpanded) : undefined
        }
        class="workbench-tab-target"
        onClick={props.onSelect}
        onKeyDown={(event) => {
          if (
            !props.onOpenMenu ||
            (event.key !== 'ContextMenu' &&
              !(event.shiftKey && event.key === 'F10'))
          )
            return;
          event.preventDefault();
          const trigger = event.currentTarget;
          const bounds = trigger.getBoundingClientRect();
          props.onOpenMenu(trigger, bounds.left, bounds.bottom);
        }}
      >
        {props.notice && (
          <span
            class="workbench-tab-notice size-2 shrink-0 rounded-full bg-accent-blue"
            title={props.notice}
          >
            <span class="sr-only">{props.notice}</span>
          </span>
        )}
        {props.icon ?? (
          <CodePullRequest className="size-4 text-brand" aria-hidden="true" />
        )}
        {props.avatar}
        <span class="workbench-tab-text">
          <span class="workbench-tab-title truncate">{props.title}</span>
          {props.account && (
            <span class="workbench-tab-account max-w-24 truncate text-fg-muted text-xs">
              {props.account}
            </span>
          )}
        </span>
      </button>
      <button
        ref={(element) => bindElement(element, () => props.closeRef)}
        type="button"
        class="workbench-tab-close"
        aria-label={t('navigation.close', {
          v1: props.label,
        })}
        aria-keyshortcuts={props.current ? props.closeKeyShortcuts : undefined}
        title={t('navigation.closeItem')}
        onClick={(event) => props.onClose(event.currentTarget)}
      >
        <Xmark className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
