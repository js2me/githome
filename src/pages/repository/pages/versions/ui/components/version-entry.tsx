import type { JSX } from 'solid-js';
import { getLocale } from '@/shared/lib/i18n';

type VersionEntryProps = {
  title: string;
  href?: string;
  label?: JSX.Element;
  actions?: JSX.Element;
  date?: string | null;
  children?: JSX.Element;
};
export const VersionEntry = (props: VersionEntryProps) => {
  return (
    <li class="min-w-0 px-4 py-3">
      <div class="flex items-start justify-between gap-2">
        <h3 class="wrap-anywhere min-w-0 font-semibold">
          {props.href ? (
            <a
              class="hover:underline"
              href={props.href}
              target="_blank"
              rel="noreferrer"
            >
              {props.title}
            </a>
          ) : (
            props.title
          )}
        </h3>
        {props.actions}
      </div>
      {(props.label || props.date) && (
        <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-fg-muted text-xs">
          {props.label && <code class="wrap-anywhere">{props.label}</code>}
          {props.date && (
            <time dateTime={props.date}>
              {new Date(props.date).toLocaleDateString(getLocale(), {
                dateStyle: 'medium',
              })}
            </time>
          )}
        </div>
      )}
      {props.children}
    </li>
  );
};
