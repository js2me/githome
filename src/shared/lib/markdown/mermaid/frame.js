window.addEventListener('message', async function render(event) {
  if (event.source !== window.parent) return;
  window.removeEventListener('message', render);

  const { sources, isDark } = event.data;
  const mermaid = globalThis.mermaid;
  const diagrams = [];
  const parser = new DOMParser();

  if (mermaid) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      suppressErrorRendering: true,
      maxTextSize: 20_000,
      maxEdges: 200,
      theme: isDark ? 'dark' : 'default',
      htmlLabels: false,
    });

    for (const [index, source] of sources.entries()) {
      try {
        const { svg } = await mermaid.render(`diagram-${index}`, source);
        const root = parser.parseFromString(
          svg,
          'image/svg+xml',
        ).documentElement;
        const width = Math.ceil(
          Number(root.getAttribute('viewBox')?.split(/\s+/)[2]),
        );
        const title = root.querySelector('title')?.textContent;
        diagrams.push(root.localName === 'svg' ? { svg, width, title } : null);
      } catch {
        diagrams.push(null);
      } finally {
        document.body.replaceChildren();
      }
    }
  }

  // The parent is a local web, Android, or Electron renderer.
  window.parent.postMessage({ diagrams }, '*');
});
