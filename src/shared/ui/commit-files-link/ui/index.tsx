import { createMemo, type JSX, mergeProps } from 'solid-js';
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
  const values = mergeProps(
    {
      get label() {
        return props.sha.slice(0, 8);
      },
    },
    props,
  );
  const content = (
    <>
      {values.children}
      {values.label}
    </>
  );
  const style = createMemo(() => cn('font-mono', values.className));
  return (
    <>
      {(() => {
        if (!values.href)
          return (
            <code class={style()} title={values.sha}>
              {content}
            </code>
          );
        return (
          <Link
            href={values.href}
            className={cn(style(), 'text-fg-link hover:underline')}
            aria-label={`${t('common.files')} · ${values.label}`}
            title={values.sha}
            onClick={values.onClick}
          >
            {content}
          </Link>
        );
      })()}
    </>
  );
}
