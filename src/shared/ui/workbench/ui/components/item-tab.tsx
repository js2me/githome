import { type JSX, mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement, type ElementRef } from '@/shared/lib/solid/dom';
import { CodePullRequest, Xmark } from '@/shared/lib/solid/icons';
export function WorkbenchItemTab(_props: {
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
  const _values = mergeProps(
    {
      icon: (
        <CodePullRequest className="size-4 text-brand" aria-hidden="true" />
      ),
    },
    _props,
  );
  return (
    <div
      class="workbench-tab workbench-item-tab"
      data-current={_values.current}
      onContextMenu={(event) => {
        if (!_values.onOpenMenu) return;
        const trigger = event.currentTarget.querySelector<HTMLButtonElement>(
          '.workbench-tab-target',
        );
        if (!trigger) return;
        event.preventDefault();
        _values.onOpenMenu(trigger, event.clientX, event.clientY);
      }}
      onMouseDown={(event) => {
        if (event.button === 1) event.preventDefault();
      }}
      onAuxClick={(event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        _values.onClose(event.currentTarget);
      }}
    >
      <button
        ref={(element) => bindElement(element, () => _values.targetRef)}
        type="button"
        title={_values.label}
        aria-current={_values.current ? 'page' : undefined}
        aria-haspopup={_values.onOpenMenu ? 'menu' : undefined}
        aria-expanded={
          _values.onOpenMenu ? Boolean(_values.menuExpanded) : undefined
        }
        class="workbench-tab-target"
        onClick={_values.onSelect}
        onKeyDown={(event) => {
          if (
            !_values.onOpenMenu ||
            (event.key !== 'ContextMenu' &&
              !(event.shiftKey && event.key === 'F10'))
          )
            return;
          event.preventDefault();
          const trigger = event.currentTarget;
          const bounds = trigger.getBoundingClientRect();
          _values.onOpenMenu(trigger, bounds.left, bounds.bottom);
        }}
      >
        {_values.notice && (
          <span
            class="workbench-tab-notice size-2 shrink-0 rounded-full bg-accent-blue"
            title={_values.notice}
          >
            <span class="sr-only">{_values.notice}</span>
          </span>
        )}
        {_values.icon}
        {_values.avatar}
        <span class="workbench-tab-text">
          <span class="workbench-tab-title truncate">{_values.title}</span>
          {_values.account && (
            <span class="workbench-tab-account max-w-24 truncate text-fg-muted text-xs">
              {_values.account}
            </span>
          )}
        </span>
      </button>
      <button
        ref={(element) => bindElement(element, () => _values.closeRef)}
        type="button"
        class="workbench-tab-close"
        aria-label={t('navigation.close', {
          v1: _values.label,
        })}
        aria-keyshortcuts={
          _values.current ? _values.closeKeyShortcuts : undefined
        }
        title={t('navigation.closeItem')}
        onClick={(event) => _values.onClose(event.currentTarget)}
      >
        <Xmark className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
