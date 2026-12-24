import { type JSX, mergeProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Link } from '@/shared/ui/route-link/ui';
export function CommitFilesLink(_props: {
  sha: string;
  href?: string;
  label?: string;
  className?: string;
  children?: JSX.Element;
  onClick?: JSX.EventHandler<HTMLAnchorElement, MouseEvent>;
}) {
  const _values = mergeProps(
    {
      get label() {
        return _props.sha.slice(0, 8);
      },
    },
    _props,
  );
  const content = (
    <>
      {_values.children}
      {_values.label}
    </>
  );
  const style = derived(() => cn('font-mono', _values.className));
  return (
    <>
      {(() => {
        if (!_values.href)
          return (
            <code class={style.value} title={_values.sha}>
              {content}
            </code>
          );
        return (
          <Link
            href={_values.href}
            className={cn(style.value, 'text-fg-link hover:underline')}
            aria-label={`${t('common.files')} · ${_values.label}`}
            title={_values.sha}
            onClick={_values.onClick}
          >
            {content}
          </Link>
        );
      })()}
    </>
  );
}
