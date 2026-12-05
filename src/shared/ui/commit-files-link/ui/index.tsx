import { Link } from 'mobx-route/react';
import type { MouseEventHandler, ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';

export function CommitFilesLink({
  sha,
  href,
  label = sha.slice(0, 8),
  className,
  children,
  onClick,
}: {
  sha: string;
  href?: string;
  label?: string;
  className?: string;
  children?: ReactNode;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}) {
  const content = (
    <>
      {children}
      {label}
    </>
  );
  const style = cn('font-mono', className);
  if (!href)
    return (
      <code className={style} title={sha}>
        {content}
      </code>
    );

  return (
    <Link
      href={href}
      className={cn(style, 'text-fg-link hover:underline')}
      aria-label={`${t('common.files')} · ${label}`}
      title={sha}
      onClick={onClick}
    >
      {content}
    </Link>
  );
}
