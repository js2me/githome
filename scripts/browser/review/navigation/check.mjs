export function navigationFile(path, ref) {
  const folder = ref === 'base-sha' ? 'old' : 'new';
  return {
    'packages/feature-14/summary.tsx': `import { Badge } from "@/badge";
const badge = <Badge state="${folder === 'old' ? 'draft' : 'ready'}" />;
export default badge;`,
    'tsconfig.json': JSON.stringify({
      compilerOptions: { paths: { '@/*': [folder + '/*'] } },
    }),
    [folder + '/badge.ts']:
      'function label() { return "ok" }\nexport function Badge() { return label() }',
  }[path];
}

export async function checkNavigation(page, base) {
  const clickWord = async (selector, name) => {
    await page.waitForSelector(selector, { visible: true });
    await page.evaluate(() => document.fonts.ready);
    const { x, y } = await page.$eval(
      selector,
      (el, name) => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const index = node.data.indexOf(name);
          if (index === -1) continue;
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + name.length);
          const rect = range.getBoundingClientRect();
          return {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          };
        }
        throw Error(el.textContent);
      },
      name,
    );
    if (selector.includes('side="new"')) {
      await page.mouse.move(x, y);
      await page.waitForSelector(selector + '[data-nav-hover]', {
        timeout: 12000,
      });
    }
    await page.mouse.click(x, y);
  };
  const preview = '[data-definition-preview]';
  const waitFor = async (path, ref, line) => {
    await page.waitForFunction(
      (selector, path, ref, line) => {
        const link = document.querySelector(selector + ' a');
        if (!link) return false;
        const q = new URL(link.href).searchParams;
        return (
          q.get('file') === path &&
          q.get('commit') === ref &&
          q.get('lines') === 'L' + line
        );
      },
      { timeout: 12000 },
      preview,
      path,
      ref,
      line,
    );
  };
  await page.setViewport({ width: 1440, height: 950 });
  await page.goto(base + '/repository/1/merge-requests/157', {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForSelector('code[data-nav-line="2"] .git-diff-token');
  await clickWord('code[data-nav-line="2"][data-nav-side="new"]', 'Badge');
  await waitFor('new/badge.ts', 'head-sha', 2);
  await clickWord(preview + ' [data-source-line-code="2"]', 'label');
  await waitFor('new/badge.ts', 'head-sha', 1);
  await page.click(preview + ' header button');
  await waitFor('new/badge.ts', 'head-sha', 2);
  await page.keyboard.press('Escape');
  await page.waitForSelector(preview, { hidden: true });
  await page.click('button[aria-label="Side-by-side"]');
  await clickWord('code[data-nav-line="2"][data-nav-side="old"]', 'Badge');
  await waitFor('old/badge.ts', 'base-sha', 2);
  await page.click(preview + ' a');
  await page.waitForFunction(
    () =>
      location.pathname.endsWith('/files') &&
      new URLSearchParams(location.search).get('lines') === 'L2',
  );
  await page.waitForSelector(
    '[data-source-linked-line][data-source-line="2"]',
    { timeout: 8000 },
  );
  console.log(
    '  ✓ definition preview, nested history, split diff, revision-specific aliases and Files',
  );
}
