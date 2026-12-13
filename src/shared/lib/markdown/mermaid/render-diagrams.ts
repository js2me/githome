import mermaidScript from 'mermaid/dist/mermaid.min.js?url&no-inline';
import bootstrap from './frame.js?raw';
import sequenceLayout from './sequence-layout.js?raw';

const mermaidSelector = [
  'pre.js-render-mermaid',
  'pre[data-canonical-lang="mermaid"]',
  'pre[data-lang="mermaid"]',
  'pre.language-mermaid',
  'pre > code.js-render-mermaid',
  'pre > code.language-mermaid',
].join(',');

export const renderMermaidDiagrams = (
  root: HTMLElement,
  isDark: boolean,
  signal: AbortSignal,
) => {
  if (signal.aborted) return;
  const blocks = new Map<HTMLElement, string>();
  for (const node of root.querySelectorAll(mermaidSelector)) {
    const pre = node.closest('pre');
    const source = (pre?.querySelector('code') ?? pre)?.textContent?.trim();
    if (pre && source && source.length <= 20_000) blocks.set(pre, source);
    if (blocks.size === 50) break;
  }
  if (!blocks.size) return;

  const frame = document.createElement('iframe');
  frame.sandbox.add('allow-scripts');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;left:-10000px;width:1000px;height:1px';

  // Keep document-provided syntax out of the app DOM and offline during layout.
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  const scriptUrl = new URL(mermaidScript, document.baseURI).href
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;');
  frame.srcdoc = `<!doctype html><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
    <script nonce="${nonce}" src="${scriptUrl}"></script>
    <script nonce="${nonce}">${sequenceLayout}\n${bootstrap}</script><body></body>`;

  const entries = [...blocks];
  const cleanup = () => {
    window.clearTimeout(timeout);
    window.removeEventListener('message', receiveDiagrams);
    signal.removeEventListener('abort', cleanup);
    frame.remove();
  };
  const receiveDiagrams = (event: MessageEvent) => {
    if (event.source !== frame.contentWindow || event.origin !== 'null') return;
    const diagrams = event.data?.diagrams;
    if (!Array.isArray(diagrams)) return;
    cleanup();

    entries.forEach(([pre], index) => {
      const diagram = diagrams[index];
      if (!root.contains(pre) || typeof diagram?.svg !== 'string') return;

      const viewport = document.createElement('div');
      viewport.className = 'markdown-mermaid-viewport';
      const image = document.createElement('img');
      image.className = 'markdown-mermaid-diagram';
      image.alt =
        typeof diagram.title === 'string' && diagram.title
          ? diagram.title
          : 'Mermaid';
      if (Number.isFinite(diagram.width) && diagram.width > 0) {
        image.width = diagram.width;
        // Keep labels legible when the Markdown column is narrow.
        image.style.minWidth = `${Math.round(diagram.width * 0.8)}px`;
      }
      viewport.append(image);
      image.src = `data:image/svg+xml,${encodeURIComponent(diagram.svg)}`;
      image.addEventListener(
        'load',
        () => {
          if (!signal.aborted && root.contains(pre)) pre.replaceWith(viewport);
        },
        { once: true },
      );
    });
  };

  const timeout = window.setTimeout(cleanup, 15_000);
  window.addEventListener('message', receiveDiagrams);
  signal.addEventListener('abort', cleanup, { once: true });
  frame.addEventListener(
    'load',
    () => {
      frame.contentWindow?.postMessage(
        { sources: entries.map(([, source]) => source), isDark },
        '*',
      );
    },
    { once: true },
  );
  document.body.append(frame);
};
