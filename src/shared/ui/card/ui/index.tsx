import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

type CardProps = {
  as?: 'article' | 'aside' | 'section' | 'div';
  rootRef?: (element: HTMLElement | null) => void;
  className?: string;
  headerClassName?: string;
  title: ReactNode;
  leading?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
};

export const Card = ({
  as: Root = 'section',
  rootRef,
  className,
  headerClassName,
  title,
  leading,
  actions,
  children,
}: CardProps) => (
  <Root
    ref={rootRef}
    className={cn(
      'glass-panel flex min-w-0 flex-col overflow-clip rounded-xl',
      className,
    )}
  >
    <header
      className={cn(
        'relative shrink-0 border-border-default border-b',
        headerClassName,
      )}
    >
      <div className="flex min-h-10 flex-wrap items-center gap-x-2 px-3 [@media(pointer:coarse)]:min-h-11">
        {leading}
        <h3 className="min-w-0 flex-1 font-semibold text-fg-default text-sm">
          {title}
        </h3>
        {actions && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 max-[380px]:basis-full max-[380px]:pb-2">
            {actions}
          </div>
        )}
      </div>
    </header>
    {children}
  </Root>
);
