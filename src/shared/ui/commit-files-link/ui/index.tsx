import type { JSX } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { Link } from '@/shared/ui/route-link/ui';
export function CommitFilesLink(props: {
  sha: string;
  href?: string;
  label?: string;
  className?: string;
  children?: JSX.Element;
  onClick?: JSX.EventHandler<HTMLAnchorElement, MouseEvent>;
}) {
  const label = () => props.label ?? props.sha.slice(0, 8);
  const content = (
    <>
      {props.children}
      {label()}
    </>
  );
  return (
    <>
      {props.href ? (
        <Link
          href={props.href}
          className={cn(
            'font-mono',
            props.className,
            'text-fg-link hover:underline',
          )}
          aria-label={`${t('common.files')} · ${label()}`}
          title={props.sha}
          onClick={props.onClick}
        >
          {content}
        </Link>
      ) : (
        <code class={cn('font-mono', props.className)} title={props.sha}>
          {content}
        </code>
      )}
    </>
  );
}
