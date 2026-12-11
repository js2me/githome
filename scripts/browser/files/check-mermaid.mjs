const sources = [
  'flowchart TD\n  A[Начало] --> B[Конец]',
  'sequenceDiagram\n  Alice->>Bob: Hello',
  'not a Mermaid diagram',
];

export const mermaidFilePath = 'diagrams.md';
export const mermaidMarkdown = sources.map(source => `\`\`\`mermaid\n${source}\n\`\`\``).join('\n\n');
export const mermaidGitLabHtml = sources.map(source =>
  `<pre data-canonical-lang="mermaid"><code class="js-render-mermaid">${source.replaceAll('>', '&gt;')}</code></pre>`,
).join('\n');

export async function checkFileMermaid({ page, base, check, useMarkdownFallback }) {
  for (const fallback of [false, true]) {
    useMarkdownFallback(fallback);
    const query = new URLSearchParams({ branch: 'main', file: mermaidFilePath });
    await page.goto(`${base}/repository/1/files?${query}`, { waitUntil: 'domcontentloaded' });
    const root = fallback ? '.repository-file-content .portable-markdown' : '.repository-file-content .gitlab-markdown:not(.portable-markdown)';
    await page.waitForFunction(selector => {
      const diagrams = [...document.querySelectorAll(`${selector} .markdown-mermaid-diagram`)];
      return diagrams.length === 2 && diagrams.every(image => image.complete && image.naturalWidth > 0);
    }, { timeout: 12000 }, root);
    check(`Markdown files render Mermaid diagrams using ${fallback ? 'local fallback' : 'GitLab HTML'} and retain invalid code`,
      await page.$eval(root, node => {
        const images = [...node.querySelectorAll('.markdown-mermaid-diagram')];
        const code = [...node.querySelectorAll('pre > code')].map(element => element.textContent.trim());
        return decodeURIComponent(images[0].src).includes('Начало') &&
          decodeURIComponent(images[1].src).includes('Hello') &&
          code.length === 1 && code[0] === 'not a Mermaid diagram';
      }));
  }
  useMarkdownFallback(false);
}
