import { ChevronRight, Clock } from '@gravity-ui/icons';
import { useId } from 'react';

export const HomeRecentRequests = ({
  title,
  empty,
  items,
}: {
  title: string;
  empty: string;
  items: {
    id: string;
    href: string;
    title: string;
    reference: string;
    open: () => void;
  }[];
}) => {
  const id = useId();
  return (
    <section className="home-panel" aria-labelledby={id}>
      <header className="home-panel-header">
        <h2 id={id}>
          <Clock className="size-4 text-fg-muted" aria-hidden />
          {title}
        </h2>
      </header>
      {items.length ? (
        <ul className="home-recent-list list-none">
          {items.map((item) => (
            <li key={item.id}>
              <button
                className="home-recent-row"
                type="button"
                data-workspace-href={item.href}
                onClick={item.open}
              >
                <span className="min-w-0">
                  <span
                    className="block truncate font-medium text-sm"
                    title={item.title}
                  >
                    {item.title}
                  </span>
                  <span className="block truncate font-mono text-fg-muted text-xs">
                    {item.reference}
                  </span>
                </span>
                <ChevronRight
                  className="size-3.5 shrink-0 text-fg-muted"
                  aria-hidden
                />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="home-explorer-message">{empty}</p>
      )}
    </section>
  );
};
