import { routeConfig } from 'mobx-route';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { userProfileHref } from '@/shared/lib/navigation/user-profile';

export function gitlabMarkdownUserHref(
  connection: { id: string; gitlabUrl: string },
  href: string,
  referenceType?: string | null,
  userId?: string | null,
  label?: string | null,
) {
  const base = new URL(normalizeGitlabBaseUrl(connection.gitlabUrl));
  if (!URL.canParse(href, base)) return;
  const url = new URL(href, base);
  const prefix = base.pathname.replace(/\/$/, '');
  if (url.origin !== base.origin || !url.pathname.startsWith(`${prefix}/`))
    return;
  const path = url.pathname.slice(prefix.length);
  const profile = /^\/-\/u\/([\w.-]+)\/?$/.exec(path);
  const username = profile?.[1] ?? /^\/([\w.-]+)\/?$/.exec(path)?.[1];
  if (!username) return;
  const isMention = referenceType
    ? referenceType === 'user'
    : Boolean(userId) ||
      label?.trim().toLowerCase() === `@${username.toLowerCase()}`;
  if (!profile && !isMention) return;
  const id =
    isMention && userId && /^[1-9]\d*$/.test(userId)
      ? Number(userId)
      : undefined;
  return userProfileHref(connection.id, { id, username });
}

export function hydrateGitlabUserLinks(
  fragment: DocumentFragment,
  connection: { id: string; gitlabUrl: string },
) {
  for (const link of fragment.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#')) continue;
    const target = gitlabMarkdownUserHref(
      connection,
      href,
      link.getAttribute('data-reference-type'),
      link.getAttribute('data-user'),
      link.textContent,
    );
    if (!target) continue;
    link.setAttribute('href', target);
    link.removeAttribute('target');
    link.removeAttribute('rel');
    link.addEventListener('click', (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      event.preventDefault();
      routeConfig.get().history.push(target);
    });
  }
}
