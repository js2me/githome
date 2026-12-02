import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const base = process.env.BASE ?? 'http://127.0.0.1:18430';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1536, height: 900 });
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const popup = '.mr-environment-history-popover:popover-open';
  const mr = '/repository/77/merge-requests/156';
  const row = popup + ' tbody tr:first-child';
  const trigger = '.mr-pipeline-environment a[href^="/repository/77/environments/462497"]';
  const open = async () => {
    if (new URL(page.url()).pathname !== mr) await page.goto(base + mr, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(trigger, { visible: true });
    await page.click(trigger);
    await page.waitForSelector(row, { visible: true });
    const links = await page.$$eval(popup + ' a[href]', (anchors) => (
      anchors.map(({ href, target }) => ({ href, target }))
    ));
    assert.ok(links.length > 10 && links.every(({ href, target }) => (href.startsWith(base + '/repository/') || href.startsWith(base + '/users/')) && !target));
  };
  const cases = [
    ['td:nth-child(5) a[href*="/details/job/"]', '/repository/77/details/job/415226708', 'Running ./deploy.sh feature'],
    ['td:nth-child(4) a[href*="/details/commit/"]', '/repository/77/details/commit/ee99a3c0e18f', './deploy.sh feature'],
    ['td:nth-child(4) a[href*="/files?"]', '/repository/77/files', '.gitlab-ci.yml'],
    ['td:nth-child(3) a[href^="/users/"]', '/users/9', '@anna'],
    ['td:nth-child(1) a[href*="/details/deployment/"]', '/repository/77/details/deployment/62025', 'Деплой #73'],
    ['td:nth-child(5) a[href*="/pipelines?"]', '/repository/77/pipelines', '#53786127'],
  ];
  for (const [selector, pathname, text] of cases) {
    await open();
    await page.click(row + ' ' + selector);
    await page.waitForFunction((route, value) => location.pathname === route && document.body.innerText.includes(value), {}, pathname, text);
    assert.equal(new URL(page.url()).origin, base);
    console.log(pathname, 'opens in GitHome');
  }
  for (const [source, target] of [
    ['/users/@anna?account=demo-gitlab', '/users/@anna'],
    ['/repository/77/details/user/9?account=demo-gitlab', '/users/9'],
  ]) {
    await page.goto(base + source);
    await page.waitForFunction((route) =>
      location.pathname === route &&
      location.search === '?account=demo-gitlab' &&
      document.querySelector('main article')?.textContent.includes('@anna'),
    {}, target);
    assert.equal(await page.$('.workbench-breadcrumbs'), null);
  }
  await page.goto(base + '/users/99999?account=demo-gitlab');
  await page.waitForFunction(() =>
    document.querySelector('main [role="alert"]')?.textContent.includes('Пользователь не найден'));
  assert.equal((await browser.pages()).length, 2); // test page and Chrome's blank page
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
