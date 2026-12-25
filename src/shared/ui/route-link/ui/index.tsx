import { routeConfig } from 'mobx-route';
import { type JSX, splitProps } from 'solid-js';

export function Link(
  props: Omit<JSX.AnchorHTMLAttributes<HTMLAnchorElement>, 'onClick'> & {
    className?: string;
    onClick?: JSX.EventHandler<HTMLAnchorElement, MouseEvent>;
  },
) {
  const [link, rest] = splitProps(props, [
    'href',
    'onClick',
    'rel',
    'className',
  ]);
  const href = () =>
    routeConfig.get().formatLinkHref?.(link.href ?? '') ?? link.href;
  return (
    <a
      {...rest}
      class={link.className}
      href={href()}
      rel={
        link.rel ??
        (rest.target === '_blank' ? 'noopener noreferrer' : undefined)
      }
      onClick={(event) => {
        if (
          event.metaKey ||
          event.shiftKey ||
          event.altKey ||
          event.ctrlKey ||
          event.button !== 0 ||
          rest.target === '_blank'
        )
          return;
        const url = href();
        link.onClick?.(event);
        if (!url || event.defaultPrevented || /^(?:[a-z]+:|\/\/)/i.test(url))
          return;
        event.preventDefault();
        routeConfig.get().history.push(url);
      }}
    />
  );
}
