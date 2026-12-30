import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(8000);
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument(() => {
    const account = {
      id: 'test',
      provider: 'gitlab',
      gitlabUrl: 'https://gitlab.test',
      gitToken: 'fixture',
    };
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
    localStorage.setItem('githome.language', 'ru');
    const empty = async () => ({ ok: true, value: [] });
    window.githomeDesktop = {
      platform: 'linux',
      localCopies: { entries: empty, list: empty, sync: empty },
    };
  });
  const repository = 'frontend/web-client';
  await mockProxy(page, '*/git-proxy/*', (request) => {
    const { pathname } = new URL(request.url());
    const json = (body) =>
      request.respond({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    if (pathname.endsWith('/projects/77'))
      return json({
        id: 77,
        name: 'Web client',
        path_with_namespace: repository,
        default_branch: 'main',
      });
    if (pathname.endsWith('/repository/branches'))
      return json([{ name: 'main', default: true }, { name: 'feature/tabs' }]);
    if (pathname.endsWith('/raw'))
      return request.respond({
        status: 200,
        contentType: 'text/plain',
        body: 'export const ok = true;',
      });
    return json([]);
  });
  const files = '.workbench-tab-target[title="frontend/web-client · Файлы"]';
  const selected = 'header .workbench-tab-scroll [aria-current="page"]';
  const section = (title) =>
    page.locator('.workbench-sections button[title="' + title + '"]').click();
  const checkSection = async (title) => {
    const expected = repository + ' · ' + title;
    await page.waitForSelector(selected + '[title="' + expected + '"]');
    assert.equal((await page.$$(selected)).length, 1);
    assert.equal(
      await page.$eval(selected, (el) => el.textContent.trim()),
      title + ' · web-client',
    );
    assert.equal(
      await page.$eval(selected + ' svg', (el) => el.innerHTML),
      await page.$eval('.workbench-sections [aria-current] svg', (el) => el.innerHTML),
    );
    assert.equal(await page.$(files + '[aria-current]'), null);
  };
  const fileUrl = new URL(
    '/repository/77/files?account=test&branch=feature%2Ftabs&file=demo.js&lines=L1',
    base,
  );
  await page.goto(fileUrl.href);
  await page.waitForSelector(files + '[aria-current="page"]');
  await page.waitForSelector('[data-source-linked-line]');
  const context = () => Object.fromEntries(new URL(page.url()).searchParams);
  const before = context();
  await section('Мерж-реквесты');
  await page.waitForSelector('[data-mr-list-filter=opened]');
  await checkSection('Мерж-реквесты');
  for (const width of [1440, 610, 390, 320]) {
    await page.setViewport({ width, height: 760 });
    await page.waitForFunction(
      (selector) => {
        const tab = document.querySelector(selector);
        const viewport = tab.closest('.workbench-tab-scroll').getBoundingClientRect();
        const rect = tab.getBoundingClientRect();
        const label = tab.querySelector('.workbench-tab-title');
        return (
          rect.left >= viewport.left - 1 &&
          rect.right <= viewport.right + 1 &&
          tab.scrollWidth <= tab.clientWidth &&
          label.clientWidth > 0 &&
          label.clientWidth >= label.scrollWidth
        );
      },
      {},
      selected,
    );
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.locator(files).click();
  await page.waitForSelector('[data-source-linked-line]');
  assert.deepEqual(context(), before);
  assert.equal((await page.$$(selected)).length, 1);
  assert.ok(await page.$(files + '[aria-current]'));
  await page.setViewport({ width: 1280, height: 800 });
  for (const title of ['Обзор', 'Задачи', 'Команда', 'Мерж-реквесты']) {
    await section(title);
    await checkSection(title);
    assert.equal((await page.$$('.workbench-item-tab')).length, 1);
  }
  await page.locator(files).click();
  await page.waitForSelector('[data-source-linked-line]');
  assert.deepEqual(context(), before);
  await section('Мерж-реквесты');
  await page.setViewport({
    width: 390,
    height: 780,
    isMobile: true,
    hasTouch: true,
  });
  await page.waitForSelector('footer .workbench-tab-scroll [aria-current]');
  assert.equal(
    await page.$eval('footer .workbench-tab-scroll [aria-current]', (el) => el.textContent),
    'Мерж-реквесты',
  );
  assert.deepEqual(errors, []);
  console.log(
    '✓ Current section follows navigation without replacing the Files tab or losing its context',
  );
} finally {
  await browser.close();
}
