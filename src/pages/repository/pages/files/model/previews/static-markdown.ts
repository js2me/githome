import DOMPurify from 'dompurify';
import { marked, Renderer } from 'marked';

function escapeText(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

// This detached view is also used for notebook cells. Never insert raw HTML,
// create media elements or fetch linked resources while preparing a preview.
export function staticMarkdown(text: string) {
  const renderer = new Renderer();
  renderer.html = ({ text }) => escapeText(text);
  renderer.image = ({ text, title }) =>
    `<em>[${escapeText(text || title || '…')}]</em>`;
  renderer.link = ({ text, href, tokens }) => {
    const label = renderer.parser.parseInline(tokens);
    return href && text !== href && /^https?:\/\//i.test(href)
      ? `${label} <small>(${escapeText(href)})</small>`
      : label;
  };
  renderer.checkbox = ({ checked }) => (checked ? '☑ ' : '☐ ');
  try {
    const html = marked.parse(text, { async: false, gfm: true, renderer });
    return DOMPurify.sanitize(html, {
      ALLOWED_TAGS: [
        'p',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'strong',
        'em',
        'del',
        'code',
        'pre',
        'small',
        'ol',
        'ul',
        'li',
        'blockquote',
        'br',
        'hr',
        'table',
        'thead',
        'tbody',
        'tr',
        'th',
        'td',
      ],
      ALLOWED_ATTR: ['align', 'start'],
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      RETURN_DOM_FRAGMENT: true,
    });
  } catch {
    // Deeply nested input can exceed the parser's recursion limit.
    const fragment = document.createDocumentFragment();
    const source = document.createElement('pre');
    source.textContent = text;
    fragment.append(source);
    return fragment;
  }
}
