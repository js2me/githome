import type { ReactNode } from 'react';
import { getLocale } from '@/shared/lib/i18n';

type VersionEntryProps = {
  title: string;
  href?: string;
  label?: string;
  date?: string | null;
  protectedLabel?: string;
  children?: ReactNode;
};

export const VersionEntry = ({
  title,
  href,
  label,
  date,
  protectedLabel,
  children,
}: VersionEntryProps) => (
  <li className="min-w-0 px-4 py-3">
    <h3 className="wrap-anywhere font-semibold">
      {href ? (
        <a
          className="hover:underline"
          href={href}
          target="_blank"
          rel="noreferrer"
        >
          {title}
        </a>
      ) : (
        title
      )}
    </h3>
    {(label || date || protectedLabel) && (
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-fg-muted text-xs">
        {label && <code className="wrap-anywhere">{label}</code>}
        {date && (
          <time dateTime={date}>
            {new Date(date).toLocaleDateString(getLocale(), {
              dateStyle: 'medium',
            })}
          </time>
        )}
        {protectedLabel && <span>{protectedLabel}</span>}
      </div>
    )}
    {children}
  </li>
);
