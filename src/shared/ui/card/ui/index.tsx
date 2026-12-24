import { children, type JSX, mergeProps } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { cn } from '@/shared/lib/cn';
import { bindElement } from '@/shared/lib/solid/dom';

type CardProps = {
  as?: 'article' | 'aside' | 'section' | 'div';
  rootRef?: (element: HTMLElement | null) => void;
  className?: string;
  headerClassName?: string;
  title: JSX.Element;
  leading?: JSX.Element;
  actions?: JSX.Element;
  children: JSX.Element;
};
export const Card = (_props: CardProps) => {
  const _values = mergeProps(
    {
      as: 'section' as const,
    },
    _props,
  );
  const Root = _values.as;
  const actions = children(() => _values.actions);
  return (
    <Dynamic
      component={Root}
      ref={(element: HTMLElement) =>
        bindElement(element, () => _values.rootRef)
      }
      class={cn(
        'glass-panel flex min-w-0 flex-col overflow-clip rounded-xl',
        _values.className,
      )}
    >
      <header
        class={cn(
          'relative shrink-0 border-border-default border-b',
          _values.headerClassName,
        )}
      >
        <div class="flex min-h-10 flex-wrap items-center gap-x-2 px-3 [@media(pointer:coarse)]:min-h-11">
          {_values.leading}
          <h3 class="min-w-0 flex-1 font-semibold text-fg-default text-sm">
            {_values.title}
          </h3>
          {actions() && (
            <div class="flex min-w-0 flex-wrap items-center gap-2 max-[380px]:basis-full max-[380px]:pb-2">
              {actions()}
            </div>
          )}
        </div>
      </header>
      {_values.children}
    </Dynamic>
  );
};
