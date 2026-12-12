import { ChevronDown } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { cn } from '@/shared/lib/cn';
import { SelectVM } from '../model/vm';

const optionClass =
  'flex w-full items-center gap-2 rounded-md py-1.5 ps-1.5 pe-3 text-start hover:bg-info-surface focus-visible:bg-info-surface disabled:opacity-50';

export const Select = withPropsViewModel(SelectVM, ({ model }) => {
  const {
    menuLabel,
    menuIcon,
    options = [],
    popup,
    onOpenChange,
    primaryAction,
    feedback,
    className,
    triggerClassName,
    size = 'm',
    disabled = false,
    menuAlign = 'end',
    openOnHover,
  } = model.payload;
  const { close } = model;
  const compact = size === 's';
  const popupPosition = menuAlign === 'start' ? 'start-0' : 'end-0';
  const popupClass = cn(
    "glass-overlay absolute top-full z-20 mt-1 w-max max-w-[calc(100vw-2rem)] rounded-lg p-1 text-fg-default text-xs before:absolute before:inset-x-0 before:bottom-full before:h-[var(--select-hover-bridge,0.25rem)] before:content-['']",
    popupPosition,
  );

  return (
    <div
      className={cn('relative flex shrink-0', className)}
      onPointerEnter={model.onPointerEnter}
      onPointerLeave={model.onPointerLeave}
      onBlur={model.onBlur}
      onKeyDown={model.onKeyDown}
    >
      {primaryAction && (
        <button
          type="button"
          aria-label={primaryAction.ariaLabel}
          title={primaryAction.ariaLabel}
          disabled={disabled || !primaryAction.onSelect}
          className={cn(
            'glass-control inline-flex items-center rounded-s-md px-2 font-medium text-xs disabled:opacity-50',
            compact
              ? 'gap-1 py-0.5'
              : 'min-h-7 gap-1.5 [@media(pointer:coarse)]:min-h-11',
          )}
          onClick={model.onPrimaryClick}
        >
          {primaryAction.icon && (
            <span aria-hidden="true" className="shrink-0 [&>svg]:size-4">
              {primaryAction.icon}
            </span>
          )}
          {primaryAction.label}
        </button>
      )}
      <details
        ref={model.menu}
        className="group/select"
        onToggle={(event) => onOpenChange?.(event.currentTarget.open)}
      >
        <summary
          aria-label={primaryAction ? menuLabel : undefined}
          aria-disabled={disabled || undefined}
          tabIndex={disabled ? -1 : undefined}
          title={primaryAction ? menuLabel : undefined}
          className={cn(
            'glass-control flex list-none items-center justify-center [&::-webkit-details-marker]:hidden',
            triggerClassName ??
              cn(
                'font-medium text-xs',
                compact
                  ? 'min-w-5 gap-1 py-0.5 group-open/select:border-[var(--glass-accent)] group-open/select:bg-[var(--glass-selected)] group-open/select:text-[var(--glass-accent)]'
                  : 'min-h-7 min-w-7 gap-1.5 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11',
                primaryAction ? 'rounded-e-md border-s-0' : 'rounded-md px-2',
              ),
            disabled && 'cursor-not-allowed opacity-50',
          )}
          ref={model.trigger}
          onClick={model.onTriggerClick}
        >
          {!primaryAction && (
            <>
              {menuIcon && (
                <span aria-hidden="true" className="shrink-0">
                  {menuIcon}
                </span>
              )}
              {menuLabel}
            </>
          )}
          {!disabled && (
            <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
          )}
        </summary>
        {popup ? (
          <div
            ref={popup.ref}
            data-select-popup
            className={cn(popupClass, popup.className)}
          >
            {popup.content}
          </div>
        ) : (
          <ul
            data-select-popup
            className={cn(
              popupClass,
              compact && !openOnHover && 'max-h-60 overflow-y-auto',
            )}
          >
            {options.map((option) => {
              const controlClass = cn(
                optionClass,
                option.selected &&
                  'bg-[var(--glass-selected)] font-semibold text-[var(--glass-accent)]',
              );
              const content = (
                <>
                  {option.icon && (
                    <span
                      aria-hidden="true"
                      className="shrink-0 [&>svg]:size-4"
                    >
                      {option.icon}
                    </span>
                  )}
                  {option.label}
                </>
              );
              return (
                <li
                  key={option.id}
                  className={cn(
                    option.separatorBefore &&
                      'mt-1 border-border-default border-t pt-1',
                  )}
                >
                  {'href' in option ? (
                    <a
                      className={controlClass}
                      aria-label={option.ariaLabel}
                      aria-current={option.selected || undefined}
                      href={option.href}
                      target={option.target}
                      rel={
                        option.target === '_blank' ? 'noreferrer' : undefined
                      }
                      onClick={() => close(true)}
                    >
                      {content}
                    </a>
                  ) : (
                    <button
                      className={controlClass}
                      aria-current={option.selected || undefined}
                      type="button"
                      disabled={!option.onSelect}
                      onClick={() => {
                        option.onSelect?.();
                        close(true);
                      }}
                    >
                      {content}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </details>
      <span
        role="status"
        data-select-popup
        className={cn(
          feedback
            ? 'glass-overlay pointer-events-none absolute top-full z-10 mt-1 w-max rounded-md px-2 py-1 text-fg-default text-xs'
            : 'sr-only',
          popupPosition,
        )}
      >
        {feedback}
      </span>
    </div>
  );
});
