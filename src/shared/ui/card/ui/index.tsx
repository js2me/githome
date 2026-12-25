import { children, type JSX } from 'solid-js';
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
export const Card = (props: CardProps) => {
  const actions = children(() => props.actions);
  return (
    <Dynamic
      component={props.as ?? 'section'}
      ref={(element: HTMLElement) => bindElement(element, () => props.rootRef)}
      class={cn(
        'glass-panel flex min-w-0 flex-col overflow-clip rounded-xl',
        props.className,
      )}
    >
      <header
        class={cn(
          'relative shrink-0 border-border-default border-b',
          props.headerClassName,
        )}
      >
        <div class="flex min-h-10 flex-wrap items-center gap-x-2 px-3 [@media(pointer:coarse)]:min-h-11">
          {props.leading}
          <h3 class="min-w-0 flex-1 font-semibold text-fg-default text-sm">
            {props.title}
          </h3>
          {actions() && (
            <div class="flex min-w-0 flex-wrap items-center gap-2 max-[380px]:basis-full max-[380px]:pb-2">
              {actions()}
            </div>
          )}
        </div>
      </header>
      {props.children}
    </Dynamic>
  );
};
