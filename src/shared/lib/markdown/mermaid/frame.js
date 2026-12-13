window.addEventListener('message', async function render(event) {
  if (event.source !== window.parent) return;
  window.removeEventListener('message', render);

  const { sources, isDark } = event.data;
  const mermaid = globalThis.mermaid;
  const diagrams = [];
  const parser = new DOMParser();

  if (mermaid) {
    const fontFamily = 'Arial, sans-serif';
    const surface = isDark ? '#202225' : '#f8fafc';
    const accent = isDark ? '#75daca' : '#087669';
    const muted = isDark ? '#8795a9' : '#64748b';
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      suppressErrorRendering: true,
      maxTextSize: 20_000,
      maxEdges: 200,
      theme: isDark ? 'redux-dark-color' : 'redux-color',
      look: 'neo',
      fontFamily,
      sequence: {
        wrap: true,
        width: 218,
        height: 48,
        wrapPadding: 12,
        mirrorActors: false,
        actorFontFamily: fontFamily,
        actorFontWeight: 600,
        messageFontFamily: fontFamily,
        noteFontFamily: fontFamily,
      },
      themeCSS: `
        rect.actor { filter: none; stroke-width: 1px !important; }
        .actor-line { stroke: ${muted}; stroke-width: 1px; stroke-dasharray: 4 5; opacity: .55; }
        .messageText, .loopText { font-size: 15px !important; paint-order: stroke; stroke: ${surface}; stroke-width: 4px; stroke-linejoin: round; }
        .messageLine0 { stroke: ${accent}; }
        .messageLine1 { stroke: ${muted}; stroke-dasharray: 5 4; }
        marker[id$="-arrowhead"] path { fill: ${accent}; stroke: ${accent}; }
        .loopLine { stroke: ${muted}; stroke-width: 1px; stroke-dasharray: 5 4; }
        .labelBox { fill: ${isDark ? '#203e3c' : '#d9f5ee'}; stroke: ${accent}; }
        .labelText, .loopText, .loopText tspan { fill: ${accent} !important; }
      `,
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
        if (root.getAttribute('aria-roledescription') === 'sequence') {
          const graph = await globalThis
            .layoutSequence(mermaid, source, isDark)
            .catch(() => null);
          if (graph) {
            diagrams.push({ ...graph, title });
            continue;
          }
        }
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
