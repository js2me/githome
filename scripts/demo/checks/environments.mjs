import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

// Run against a fresh disposable demo because the check mutates its fixtures.
const base = process.env.BASE ?? 'http://127.0.0.1:18436';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1536, height: 900 });
  page.setDefaultTimeout(12_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const table = '.environments-table';
  const list = '/repository/77/environments';
  const history = 'table[aria-label="История деплоев"] tbody tr';
  const openList = async () => {
    await page.goto(base + list, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(table, { visible: true });
  };
  const confirm = async () => {
    await page.waitForSelector('dialog[open] button[type="submit"]');
    await page.click('dialog[open] button[type="submit"]');
    await page.waitForSelector('dialog[open]', { hidden: true });
  };
  const inTable = (text) => page.waitForFunction((selector, value) => (
    document.querySelector(selector)?.innerText.includes(value)
  ), {}, table, text);

  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await inTable('Последний деплой');
  assert.equal(new URL(page.url()).pathname, list);
  await page.waitForSelector('nav [aria-current="page"]::-p-text(Окружения)');
  if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT });

  await page.click('a[href*="folder=feature"]');
  const preview = 'a[href^="/repository/77/environments/462497?"]';
  await page.waitForSelector(preview);
  await page.click(preview);
  await page.waitForSelector(history);
  await page.click('button[aria-label="Следующая страница"]');
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 4, {}, history);
  console.log('Project navigation, folders and paginated history');

  await openList();
  await page.type('input[type="search"][aria-label="Поиск по названию окружения"]', 'production');
  await page.waitForFunction(() => location.search.includes('search=production') &&
    document.querySelectorAll('.environments-table tbody tr').length === 1);
  await page.click('button[aria-label="Остановить production"]');
  await confirm();
  await page.waitForFunction(() => document.body.innerText.includes('По вашему запросу ничего не найдено'));
  await page.click('.environments-tab[href*="scope=stopped"]');
  await inTable('production');
  console.log('Search, stop confirmation and Stopped tab');

  await openList();
  await page.click('summary[aria-label="Развернуть в dev"]');
  await page.click('button::-p-text(deploy-dev)');
  await confirm();
  await page.waitForSelector('summary[aria-label="Развернуть в dev"]', { hidden: true });
  console.log('Play deployment job and refresh');

  await page.click('button::-p-text(Включить Review Apps)');
  await page.waitForSelector('dialog[open] .job-trace');
  await page.click('dialog[open] button::-p-text(Закрыть)');
  await page.click('button::-p-text(Новое окружение)');
  await page.waitForSelector('dialog[open] input[name="name"]');
  await page.type('dialog[open] input[name="name"]', 'smoke-test');
  await confirm();
  await page.waitForFunction(() => document.querySelector('#environment-heading')?.textContent === 'smoke-test');
  console.log('Review Apps instructions and creating an environment');

  await openList();
  await page.click('.workbench-command');
  await page.waitForSelector('dialog[open] input');
  await page.keyboard.type('https://gitlab.deploy.demo.invalid/oneui/frontend/cicd-templates/-/environments?scope=stopped');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.search.includes('scope=stopped') && !document.querySelector('dialog[open]'));
  await inTable('production');
  console.log('Opening an original GitLab list link');
  await page.click('summary[aria-label="Другие действия для sandbox"]');
  await page.click('details[open] button::-p-text(Удалить окружение)');
  await confirm();
  assert.equal(await page.$('a[href^="/repository/77/environments/462505"]'), null);
  console.log('Delete a stopped environment');

  await openList();
  await page.click('button::-p-text(Очистить окружения)');
  const before = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await page.$eval('dialog[open] input[name="before"]', (input, value) => { input.value = value; }, before);
  await confirm();
  assert.equal(await page.$('a[href*="folder=storybook"]'), null);
  console.log('Clean up stale environments by date');

  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.waitForSelector('.environments-page', { visible: true });
  const width = await page.$eval('.environments-page', (section) => [section.scrollWidth, section.clientWidth]);
  assert.ok(width[0] <= width[1] + 1, `Mobile layout overflow: ${width.join(' vs ')}`);
  assert.deepEqual(errors, []);
  console.log('Mobile layout and no unhandled page errors');
} finally {
  await browser.close();
}
