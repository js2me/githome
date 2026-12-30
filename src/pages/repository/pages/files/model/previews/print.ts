import { staticMarkdown } from './static-markdown';

let previous: (() => void) | undefined;

export function canPrintMarkdown() {
  return (
    typeof window.print === 'function' && CSS.supports('selector(:has(*))')
  );
}

export function printMarkdown(text: string) {
  previous?.();
  // Print from the entire file, independently of scroll position, collapsed
  // code and any virtualized/search-highlighted DOM on the Files page.
  const page = document.createElement('article');
  page.className = 'repository-print repository-static-markdown';
  page.append(staticMarkdown(text));
  document.body.append(page);
  const release = () => {
    window.removeEventListener('afterprint', release);
    window.clearTimeout(timer);
    page.remove();
    previous = undefined;
  };
  const timer = window.setTimeout(release, 120000);
  previous = release;
  window.addEventListener('afterprint', release, { once: true });
  try {
    window.print();
    return true;
  } catch {
    release();
    return false;
  }
}
