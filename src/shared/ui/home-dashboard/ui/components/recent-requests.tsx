import { createUniqueId } from 'solid-js';
import { ChevronRight, Clock } from '@/shared/lib/solid/icons';
export const HomeRecentRequests = (props: {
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
  const id = createUniqueId();
  return (
    <section class="home-panel" aria-labelledby={id}>
      <header class="home-panel-header">
        <h2 id={id}>
          <Clock className="size-4 text-fg-muted" aria-hidden="true" />
          {props.title}
        </h2>
      </header>
      {props.items.length ? (
        <ul class="home-recent-list list-none">
          {props.items.map((item) => (
            <li>
              <button
                class="home-recent-row"
                type="button"
                data-workspace-href={item.href}
                onClick={item.open}
              >
                <span class="min-w-0">
                  <span
                    class="block truncate font-medium text-sm"
                    title={item.title}
                  >
                    {item.title}
                  </span>
                  <span class="block truncate font-mono text-fg-muted text-xs">
                    {item.reference}
                  </span>
                </span>
                <ChevronRight
                  className="size-3.5 shrink-0 text-fg-muted"
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p class="home-explorer-message">{props.empty}</p>
      )}
    </section>
  );
};
