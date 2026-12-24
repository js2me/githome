import { withPropsViewModel } from 'mobx-view-model-solid';
import { mergeProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { ChevronDown } from '@/shared/lib/solid/icons';
import { SelectVM } from '../model/vm';

const optionClass =
  'flex w-full items-center gap-2 rounded-md py-1.5 ps-1.5 pe-3 text-start hover:bg-info-surface focus-visible:bg-info-surface disabled:opacity-50';
export const Select = withPropsViewModel(SelectVM, ({ model }) => {
  const _values = mergeProps(
    {
      size: 'm',
      disabled: false,
      menuAlign: 'end',
    },
    () => model.payload,
  );
  const compact = derived(() => _values.size === 's');
  const popupPosition = derived(() =>
    _values.menuAlign === 'start' ? 'start-0' : 'end-0',
  );
  const popupClass = derived(() =>
    cn(
      "glass-overlay absolute top-full z-20 mt-1 w-max max-w-[calc(100vw-2rem)] rounded-lg p-1 text-fg-default text-xs before:absolute before:inset-x-0 before:bottom-full before:h-[var(--select-hover-bridge,0.25rem)] before:content-['']",
      popupPosition.value,
    ),
  );
  return (
    <div
      class={cn('relative flex shrink-0', _values.className)}
      onPointerEnter={model.onPointerEnter}
      onPointerLeave={model.onPointerLeave}
      onFocusOut={model.onBlur}
      onKeyDown={model.onKeyDown}
    >
      {_values.primaryAction && (
        <button
          type="button"
          aria-label={_values.primaryAction.ariaLabel}
          title={_values.primaryAction.ariaLabel}
          disabled={_values.disabled || !_values.primaryAction.onSelect}
          class={cn(
            'glass-control inline-flex items-center rounded-s-md px-2 font-medium text-xs disabled:opacity-50',
            compact.value
              ? 'gap-1 py-0.5'
              : 'min-h-7 gap-1.5 [@media(pointer:coarse)]:min-h-11',
          )}
          onClick={model.onPrimaryClick}
        >
          {_values.primaryAction.icon && (
            <span aria-hidden="true" class="shrink-0 [&>svg]:size-4">
              {_values.primaryAction.icon}
            </span>
          )}
          {_values.primaryAction.label}
        </button>
      )}
      <details
        ref={(element) => bindElement(element, () => model.menu)}
        class="group/select"
        onToggle={(event) => _values.onOpenChange?.(event.currentTarget.open)}
      >
        <summary
          aria-label={_values.primaryAction ? _values.menuLabel : undefined}
          aria-disabled={_values.disabled || undefined}
          tabIndex={_values.disabled ? -1 : undefined}
          title={_values.primaryAction ? _values.menuLabel : undefined}
          class={cn(
            'glass-control flex list-none items-center justify-center [&::-webkit-details-marker]:hidden',
            _values.triggerClassName ??
              cn(
                'font-medium text-xs',
                compact.value
                  ? 'min-w-5 gap-1 py-0.5 group-open/select:border-[var(--glass-accent)] group-open/select:bg-[var(--glass-selected)] group-open/select:text-[var(--glass-accent)]'
                  : 'min-h-7 min-w-7 gap-1.5 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11',
                _values.primaryAction
                  ? 'rounded-e-md border-s-0'
                  : 'rounded-md px-2',
              ),
            _values.disabled && 'cursor-not-allowed opacity-50',
          )}
          ref={(element) => bindElement(element, () => model.trigger)}
          onClick={model.onTriggerClick}
        >
          {!_values.primaryAction && (
            <>
              {_values.menuIcon && (
                <span aria-hidden="true" class="shrink-0">
                  {_values.menuIcon}
                </span>
              )}
              {_values.menuLabel}
            </>
          )}
          {!_values.disabled && (
            <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
          )}
        </summary>
        {_values.popup ? (
          <div
            ref={(element) => bindElement(element, () => _values.popup?.ref)}
            data-select-popup
            class={cn(popupClass.value, _values.popup.className)}
          >
            {_values.popup.content}
          </div>
        ) : (
          <ul
            data-select-popup
            class={cn(
              popupClass.value,
              compact.value &&
                !_values.openOnHover &&
                'max-h-60 overflow-y-auto',
            )}
          >
            {(_values.options ?? []).map((option) => {
              const controlClass = cn(
                optionClass,
                option.selected &&
                  'bg-[var(--glass-selected)] font-semibold text-[var(--glass-accent)]',
              );
              const content = (
                <>
                  {option.icon && (
                    <span aria-hidden="true" class="shrink-0 [&>svg]:size-4">
                      {option.icon}
                    </span>
                  )}
                  {option.label}
                </>
              );
              return (
                <li
                  class={cn(
                    option.separatorBefore &&
                      'mt-1 border-border-default border-t pt-1',
                  )}
                >
                  {'href' in option ? (
                    <a
                      class={controlClass}
                      aria-label={option.ariaLabel}
                      aria-current={option.selected || undefined}
                      href={option.href}
                      target={option.target}
                      rel={
                        option.target === '_blank' ? 'noreferrer' : undefined
                      }
                      onClick={() => model.close(true)}
                    >
                      {content}
                    </a>
                  ) : (
                    <button
                      class={controlClass}
                      aria-current={option.selected || undefined}
                      type="button"
                      disabled={!option.onSelect}
                      onClick={() => {
                        option.onSelect?.();
                        model.close(true);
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
        class={cn(
          _values.feedback
            ? 'glass-overlay pointer-events-none absolute top-full z-10 mt-1 w-max rounded-md px-2 py-1 text-fg-default text-xs'
            : 'sr-only',
          popupPosition.value,
        )}
      >
        {_values.feedback}
      </span>
    </div>
  );
});
