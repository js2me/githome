import { ChevronDown } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { cn } from '@/shared/lib/cn';
import { SelectVM } from '../model/vm';

const optionClass =
  'flex w-full items-center gap-2 rounded-md py-1.5 ps-1.5 pe-3 text-start hover:bg-info-surface focus-visible:bg-info-surface disabled:opacity-50';

export const Select = withPropsViewModel(SelectVM, ({ model }) => {
  const { menuLabel, options, primaryAction, feedback, className } =
    model.payload;
  const { close } = model;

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
          disabled={!primaryAction.onSelect}
          className="glass-control inline-flex min-h-7 items-center gap-1.5 rounded-s-md px-2 font-medium text-xs disabled:opacity-50 [@media(pointer:coarse)]:min-h-11"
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
      <details ref={model.menu}>
        <summary
          aria-label={primaryAction ? menuLabel : undefined}
          title={primaryAction ? menuLabel : undefined}
          className={cn(
            'glass-control flex min-h-7 min-w-7 list-none items-center justify-center gap-1.5 font-medium text-xs [&::-webkit-details-marker]:hidden [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11',
            primaryAction ? 'rounded-e-md border-s-0' : 'rounded-md px-2',
          )}
          ref={model.trigger}
          onClick={model.onTriggerClick}
        >
          {!primaryAction && menuLabel}
          <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
        </summary>
        <ul
          data-select-popup
          className="glass-overlay absolute end-0 top-full z-20 mt-1 w-max max-w-[calc(100vw-2rem)] rounded-lg p-1 text-fg-default text-xs before:absolute before:inset-x-0 before:bottom-full before:h-[var(--select-hover-bridge,0.25rem)] before:content-['']"
        >
          {options.map((option) => {
            const content = (
              <>
                {option.icon && (
                  <span aria-hidden="true" className="shrink-0 [&>svg]:size-4">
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
                    className={optionClass}
                    href={option.href}
                    target={option.target}
                    rel={option.target === '_blank' ? 'noreferrer' : undefined}
                    onClick={() => close(true)}
                  >
                    {content}
                  </a>
                ) : (
                  <button
                    className={optionClass}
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
      </details>
      <span
        role="status"
        data-select-popup
        className={
          feedback
            ? 'glass-overlay pointer-events-none absolute end-0 top-full z-10 mt-1 w-max rounded-md px-2 py-1 text-fg-default text-xs'
            : 'sr-only'
        }
      >
        {feedback}
      </span>
    </div>
  );
});
