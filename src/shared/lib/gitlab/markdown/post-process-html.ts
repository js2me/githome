import { normalizeGitlabBaseUrl } from '@/shared/api/gitlab';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';

const isExternalUrl = (href: string) => /^https?:\/\//i.test(href);

export const postProcessGitLabHtml = (
  html: string,
  connection: GitLabConnection,
) => {
  if (!html.trim()) {
    return '';
  }

  const baseUrl = normalizeGitlabBaseUrl(connection.gitlabUrl);
  const base = new URL(baseUrl);
  const prefix = base.pathname.replace(/\/$/, '');
  const document = new DOMParser().parseFromString(html, 'text/html');

  for (const link of document.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href');
    if (!href) {
      continue;
    }

    if (href.startsWith('//') && URL.canParse(href, base)) {
      link.setAttribute('href', new URL(href, base).href);
    } else if (href.startsWith('/') && !href.startsWith('//')) {
      const alreadyPrefixed = href === prefix || href.startsWith(`${prefix}/`);
      link.setAttribute(
        'href',
        `${alreadyPrefixed ? base.origin : baseUrl}${href}`,
      );
    }

    if (isExternalUrl(link.getAttribute('href') ?? '')) {
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    }
  }

  return document.body.innerHTML;
};

export const sanitizeGitlabCodeBlocks = (html: string) => {
  if (!html.trim()) {
    return '';
  }

  const document = new DOMParser().parseFromString(html, 'text/html');

  for (const pre of document.querySelectorAll('pre')) {
    for (const element of pre.querySelectorAll('[style]')) {
      element.removeAttribute('style');
    }

    pre.classList.add('gitlab-markdown-code-pre');
  }

  return document.body.innerHTML;
};
