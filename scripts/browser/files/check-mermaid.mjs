const sources = [
  'flowchart TD\n  A[Начало] --> B[Конец]',
  `sequenceDiagram
    participant Host as Хост (One Web или standalone Nova)
    participant Server as Сервер remote или локальный Vite
    participant Remote as Код remote в браузере
    participant Platform as Платформа владельца
    Host->>Host: Прочитать front-config и учесть зависимости
    Host->>Server: Загрузить remoteEntry.js и модуль ./main
    Server-->>Host: Код remote и метаданные версии платформы
    Host->>Host: Проверить совместимость платформы
    opt Remote принадлежит приложению в One Web
      Host->>Host: Дождаться appReady
    end
    Host->>Remote: Вызвать инициализатор с platform
    Remote->>Platform: Зарегистрировать вкладки, меню или маршруты
    Remote-->>Host: Вернуть cleanup или { api, cleanup }
    Host->>Platform: Получить расширения для текущей страницы
    Platform-->>Host: Зарегистрированные расширения
    Host->>Host: Показать интерфейс и загрузить нужные компоненты
    opt Отключение или повторное подключение remote
        Host->>Remote: Вызвать cleanup
        Host->>Platform: Удалить оставшиеся регистрации remote
    end`,
  'sequenceDiagram\n  A->>B: Request\n  Note over B: Keep this note',
  'not a Mermaid diagram',
];

export const mermaidFilePath = 'diagrams.md';
export const mermaidMarkdown = sources.map(source => `\`\`\`mermaid\n${source}\n\`\`\``).join('\n\n');
export const mermaidGitLabHtml = sources.map(source =>
  `<pre data-canonical-lang="mermaid"><code class="js-render-mermaid">${source.replaceAll('>', '&gt;')}</code></pre>`,
).join('\n');

export async function checkFileMermaid({ page, base, check, useMarkdownFallback }) {
  // A successful GitLab render is cached across reloads. Exercise the fallback first.
  for (const fallback of [true, false]) {
    useMarkdownFallback(fallback);
    const query = new URLSearchParams({ branch: 'main', file: mermaidFilePath });
    await page.goto(`${base}/repository/1/files?${query}`, { waitUntil: 'domcontentloaded' });
    const root = fallback ? '.repository-file-content .portable-markdown' : '.repository-file-content .gitlab-markdown:not(.portable-markdown)';
    await page.waitForFunction(selector => {
      const diagrams = [...document.querySelectorAll(`${selector} .markdown-mermaid-diagram`)];
      return diagrams.length === 3 && diagrams.every(image => image.complete && image.naturalWidth > 0);
    }, { timeout: 12000 }, root);
    check(`Markdown files render Mermaid diagrams using ${fallback ? 'local fallback' : 'GitLab HTML'} and retain invalid code`,
      await page.$eval(root, node => {
        const images = [...node.querySelectorAll('.markdown-mermaid-diagram')];
        const code = [...node.querySelectorAll('pre > code')].map(element => element.textContent.trim());
        const viewport = images[1].closest('.markdown-mermaid-viewport');
        viewport.style.width = '240px';
        const svg = new DOMParser().parseFromString(decodeURIComponent(images[1].src.split(',').slice(1).join(',')), 'image/svg+xml');
        if (images[1].hidden || svg.querySelectorAll('.connection').length !== 9 ||
            svg.querySelectorAll('.local-action').length !== 4 ||
            svg.querySelectorAll('.condition').length !== 2) return false;
        return viewport.scrollWidth > viewport.clientWidth &&
          decodeURIComponent(images[0].src).includes('Начало') &&
          decodeURIComponent(images[1].src).includes('appReady') &&
          decodeURIComponent(images[2].src).includes('Keep this note') &&
          code.length === 1 && code[0] === 'not a Mermaid diagram';
      }));
  }
  useMarkdownFallback(false);
}
