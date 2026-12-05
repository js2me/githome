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
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('githome.language', 'ru');
    localStorage.setItem('githome:connections', JSON.stringify({
      activeId: 'versions-test',
      items: [{ id: 'versions-test', provider: 'gitlab', gitlabUrl: 'https://gitlab.example', gitToken: 'test-token' }],
    }));
  });

  const projectUrl = 'https://gitlab.example/team/demo';
  const project = { id: 77, name: 'Demo', path_with_namespace: 'team/demo', web_url: projectUrl, default_branch: 'main' };
  const makeTag = (name) => ({ name, protected: true, message: 'Tag message', commit: { short_id: '8cbfa03' } });
  const requests = [];
  let releaseAttempts = 0;
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));

  await mockProxy(page, '*/git-proxy/*', async (request) => {
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/git-proxy\/gitlab\.example\/api\/v4/, '');
    let body = [];
    let status = 200;
    const headers = {};

    if (path === '/user') body = { id: 9, name: 'Test User', username: 'tester' };
    else if (path === '/projects/77') body = project;
    else if (path === '/projects/77/repository/tags') {
      const number = url.searchParams.get('page');
      requests.push(`tags:${number}`);
      if (number === '1') {
        headers['X-Next-Page'] = '2';
        body = [makeTag('release/v2')];
      } else body = [makeTag('v1')];
    } else if (path === '/projects/77/releases') {
      requests.push('releases');
      if (++releaseAttempts === 1) {
        status = 503;
        body = { message: 'Unavailable' };
      } else {
        body = [{
          tag_name: 'release/v2',
          name: 'Demo release',
          description: '**Release notes**',
          released_at: '2026-12-01T00:00:00Z',
        }];
      }
    } else if (path.includes('/repository/')) status = 404;

    await request.respond({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });
  });

  const control = (name, role) =>
    page.locator(`::-p-aria([name=${JSON.stringify(name)}][role="${role}"])`);
  const button = (name) => control(name, 'button');
  const link = (name) => control(name, 'link');

  await page.goto(`${base}/repository/77/merge-requests`);
  await button('Теги и релизы').click();
  await link('release/v2').wait();
  assert.deepEqual(requests, ['tags:1']);
  assert(await page.$('.workbench-sections button[title="Теги и релизы"][aria-current="page"]'));
  assert(await page.$(`a[href="${projectUrl}/-/tags/release%2Fv2"]`));
  assert.equal(new URL(page.url()).searchParams.get('account'), 'versions-test');

  await button('Загрузить ещё').click();
  await link('v1').wait();
  assert.deepEqual(requests, ['tags:1', 'tags:2']);

  await link('Релизы').click();
  await page.waitForSelector('[role="alert"]');
  await button('Повторить').click();
  await link('Demo release').wait();
  await page.waitForSelector('.portable-markdown strong');
  assert(await page.$(`a[href="${projectUrl}/-/releases/release%2Fv2"]`));
  assert.equal(new URL(page.url()).searchParams.get('tab'), 'releases');

  await page.reload();
  await link('Demo release').wait();
  assert.equal(new URL(page.url()).searchParams.get('account'), 'versions-test');
  await link('Теги').click();
  await link('release/v2').wait();
  assert(!new URL(page.url()).searchParams.has('tab'));
  assert.deepEqual(errors, []);
  console.log('Tags and releases browser check passed');
} finally {
  await browser.close();
}
