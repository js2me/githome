import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, For } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronDown } from '@/shared/lib/solid/icons';
import { SelectVM } from '../model/vm';
import { SelectItem } from './components/select-item';

export const Select = withPropsViewModel(SelectVM, ({ model }) => {
  const options = createMemo(
    () => new Map(model.payload.options?.map((option) => [option.id, option])),
  );
  const compact = () => model.payload.size === 's';
  const popupClass = createMemo(() =>
    cn(
      "glass-overlay absolute top-full z-20 mt-1 w-max max-w-[calc(100vw-2rem)] rounded-lg p-1 text-fg-default text-xs before:absolute before:inset-x-0 before:bottom-full before:h-[var(--select-hover-bridge,0.25rem)] before:content-['']",
      model.payload.menuAlign === 'start' ? 'start-0' : 'end-0',
    ),
  );
  return (
    <div
      class={cn('relative flex shrink-0', model.payload.className)}
      onPointerEnter={model.onPointerEnter}
      onPointerLeave={model.onPointerLeave}
      onFocusOut={model.onBlur}
      onKeyDown={model.onKeyDown}
    >
      {model.payload.primaryAction && (
        <button
          type="button"
          aria-label={model.payload.primaryAction.ariaLabel}
          title={model.payload.primaryAction.ariaLabel}
          disabled={
            model.payload.disabled || !model.payload.primaryAction.onSelect
          }
          class={cn(
            'glass-control inline-flex items-center rounded-s-md px-2 font-medium text-xs disabled:opacity-50',
            compact()
              ? 'gap-1 py-0.5'
              : 'min-h-7 gap-1.5 [@media(pointer:coarse)]:min-h-11',
          )}
          onClick={model.onPrimaryClick}
        >
          {model.payload.primaryAction.icon && (
            <span aria-hidden="true" class="shrink-0 [&>svg]:size-4">
              {model.payload.primaryAction.icon}
            </span>
          )}
          {model.payload.primaryAction.label}
        </button>
      )}
      <details
        ref={(element) => bindElement(element, () => model.menu)}
        class="group/select"
        onToggle={(event) =>
          model.payload.onOpenChange?.(event.currentTarget.open)
        }
      >
        <summary
          aria-label={
            model.payload.primaryAction ? model.payload.menuLabel : undefined
          }
          aria-disabled={model.payload.disabled || undefined}
          tabIndex={model.payload.disabled ? -1 : undefined}
          title={
            model.payload.primaryAction ? model.payload.menuLabel : undefined
          }
          class={cn(
            'glass-control flex list-none items-center justify-center [&::-webkit-details-marker]:hidden',
            model.payload.triggerClassName ??
              cn(
                'font-medium text-xs',
                compact()
                  ? 'min-w-5 gap-1 py-0.5 group-open/select:border-[var(--glass-accent)] group-open/select:bg-[var(--glass-selected)] group-open/select:text-[var(--glass-accent)]'
                  : 'min-h-7 min-w-7 gap-1.5 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11',
                model.payload.primaryAction
                  ? 'rounded-e-md border-s-0'
                  : 'rounded-md px-2',
              ),
            model.payload.disabled && 'cursor-not-allowed opacity-50',
          )}
          ref={(element) => bindElement(element, () => model.trigger)}
          onClick={model.onTriggerClick}
        >
          {!model.payload.primaryAction && (
            <>
              {model.payload.menuIcon && (
                <span aria-hidden="true" class="shrink-0">
                  {model.payload.menuIcon}
                </span>
              )}
              {model.payload.menuLabel}
            </>
          )}
          {!model.payload.disabled && (
            <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
          )}
        </summary>
        {model.payload.popup ? (
          <div
            ref={(element) =>
              bindElement(element, () => model.payload.popup?.ref)
            }
            data-select-popup
            class={cn(popupClass(), model.payload.popup.className)}
          >
            {model.payload.popup.content}
          </div>
        ) : (
          <ul
            data-select-popup
            class={cn(
              popupClass(),
              compact() &&
                !model.payload.openOnHover &&
                'max-h-60 overflow-y-auto',
            )}
          >
            <For each={Array.from(options().keys())}>
              {(id) => (
                <SelectItem
                  option={options().get(id)!}
                  onClose={() => model.close(true)}
                />
              )}
            </For>
          </ul>
        )}
      </details>
      <span
        role="status"
        data-select-popup
        class={cn(
          model.payload.feedback
            ? 'glass-overlay pointer-events-none absolute top-full z-10 mt-1 w-max rounded-md px-2 py-1 text-fg-default text-xs'
            : 'sr-only',
          model.payload.menuAlign === 'start' ? 'start-0' : 'end-0',
        )}
      >
        {model.payload.feedback}
      </span>
    </div>
  );
});
