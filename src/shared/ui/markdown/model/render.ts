import DOMPurify from 'dompurify';
import { marked } from 'marked';

const markdownTags = [
  'a',
  'b',
  'blockquote',
  'br',
  'code',
  'dd',
  'del',
  'details',
  'div',
  'dl',
  'dt',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'input',
  'kbd',
  'li',
  'ol',
  'p',
  'pre',
  's',
  'span',
  'strong',
  'sub',
  'summary',
  'sup',
  'table',
  'tbody',
  'td',
  'th',
  'thead',
  'tr',
  'ul',
];

const resolveUrl = (
  value: string | null,
  baseUrl: string | undefined,
  image = false,
) => {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value, baseUrl);
    return (url.protocol === 'http:' ||
      url.protocol === 'https:' ||
      (!image && url.protocol === 'mailto:')) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
};

export const renderMarkdown = (text: string, baseUrl?: string) => {
  const fragment = DOMPurify.sanitize(
    marked.parse(text, { async: false, gfm: true, breaks: true }),
    {
      ALLOWED_TAGS: markdownTags,
      ALLOWED_ATTR: [
        'align',
        'alt',
        'checked',
        'class',
        'disabled',
        'href',
        'src',
        'start',
        'title',
        'type',
        'open',
      ],
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      RETURN_DOM_FRAGMENT: true,
    },
  );

  for (const element of fragment.querySelectorAll('[class]')) {
    const lang = element.matches('pre > code')
      ? [...element.classList].find((item) =>
          /^language-[a-z0-9#+._-]+$/i.test(item),
        )
      : undefined;
    element.removeAttribute('class');
    if (lang) element.parentElement?.classList.add(lang);
  }

  for (const link of fragment.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = resolveUrl(link.getAttribute('href'), baseUrl);
    if (!href) {
      link.removeAttribute('href');
      continue;
    }
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }

  for (const image of fragment.querySelectorAll('img')) {
    const src = resolveUrl(image.getAttribute('src'), baseUrl, true);
    if (!src) {
      image.replaceWith(image.alt);
      continue;
    }
    image.src = src;
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
  }

  for (const input of fragment.querySelectorAll('input')) {
    if (input.type === 'checkbox') input.disabled = true;
    else input.remove();
  }

  return fragment;
};
