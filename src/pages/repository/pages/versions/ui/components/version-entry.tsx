import type { JSX } from 'solid-js';
import { getLocale } from '@/shared/lib/i18n';

type VersionEntryProps = {
  title: string;
  href?: string;
  label?: JSX.Element;
  date?: string | null;
  children?: JSX.Element;
};
export const VersionEntry = (_props: VersionEntryProps) => {
  return (
    <li class="min-w-0 px-4 py-3">
      <h3 class="wrap-anywhere font-semibold">
        {_props.href ? (
          <a
            class="hover:underline"
            href={_props.href}
            target="_blank"
            rel="noreferrer"
          >
            {_props.title}
          </a>
        ) : (
          _props.title
        )}
      </h3>
      {(_props.label || _props.date) && (
        <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-fg-muted text-xs">
          {_props.label && <code class="wrap-anywhere">{_props.label}</code>}
          {_props.date && (
            <time dateTime={_props.date}>
              {new Date(_props.date).toLocaleDateString(getLocale(), {
                dateStyle: 'medium',
              })}
            </time>
          )}
        </div>
      )}
      {_props.children}
    </li>
  );
};
