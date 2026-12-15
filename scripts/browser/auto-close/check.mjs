import assert from 'node:assert/strict';
import { once } from 'node:events';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
page.setDefaultTimeout(10_000);
const errors = [];
page.on('pageerror', error => errors.push(error));
const panel = 'section[aria-labelledby="mr-auto-close-title"]';
const input = panel + ' input';
const submit = panel + ' button[type=submit]';
const disable = panel + ' button[type=button]';
const status = panel + ' [role=status]';
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('githome:mr-auto-close') ?? '[]'));
const screenshot = async name => {
  if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + '/' + name + '.png' });
};
const confirm = async accept => {
  const prompt = once(page, 'dialog', { signal: AbortSignal.timeout(5000) });
  const click = page.click(submit);
  const [dialog] = await prompt;
  if (accept) await dialog.accept();
  else await dialog.dismiss();
  await click;
  assert.equal(dialog.type(), 'confirm');
  assert.match(dialog.message(), /tools\/app/);
};
const amount = async value => {
  await page.focus(input);
  await page.$eval(input, el => el.select());
  await page.keyboard.press('Backspace');
  await page.type(input, value);
};
const reads = [];
const writes = [];
const old = { id: 1001, project_id: 77, iid: 12, state: 'opened', created_at: '2020-01-01T00:00:00Z' };
try {
  await page.setViewport({ width: 1420, height: 850 });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('githome.language', sessionStorage.getItem('test.locale') ?? 'ru');
    localStorage.setItem('githome:connections', JSON.stringify({
      activeId: 'one',
      items: ['one', 'two'].map(id => ({ id, provider: 'gitlab', gitlabUrl: 'https://gitlab.example', gitToken: 'token-' + id })),
    }));
  });
  await mockProxy(page, '*/git-proxy/*', async request => {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4').at(-1);
    const token = request.headers()['private-token'];
    const send = body => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === '/projects/77') return send({ id: 77, name: 'App', path_with_namespace: 'tools/app', web_url: 'https://gitlab.example/tools/app' });
    if (path === '/user') return send({ id: 1, name: 'Test', username: 'test' });
    if (path === '/projects/77/merge_requests' && url.searchParams.has('created_before')) {
      reads.push(token);
      return send([old, { ...old, id: 1002, iid: 13, state: 'closed' }]);
    }
    if (request.method() === 'PUT') {
      writes.push({ path, token, body: JSON.parse(request.postData()) });
      old.state = 'closed';
      return send(old);
    }
    return send([]);
  });
  const project = base + '/repository/77/settings?account=two';
  await page.goto(project);
  await page.locator('nav ::-p-text(Автозакрытие MR)').click();
  await page.waitForSelector(input);
  assert.equal(new URL(page.url()).searchParams.get('section'), 'auto-close');
  assert.equal(await page.$eval(input, el => el.value), '30');
  assert.equal(await page.$(disable), null);
  await screenshot('initial');
  await amount('0');
  assert.ok(await page.$eval(submit, el => el.disabled));
  await amount('12');
  await page.select(panel + ' select', 'hour');
  await confirm(false);
  assert.deepEqual(await saved(), []);
  assert.deepEqual(reads, []);
  await confirm(true);
  await page.waitForFunction(selector => document.querySelector(selector)?.textContent.endsWith('1'), {}, status);
  assert.deepEqual(writes, [{ path: '/projects/77/merge_requests/12', token: 'token-two', body: { state_event: 'close' } }]);
  assert.deepEqual(reads, ['token-two']);
  assert.equal((await saved())[0].amount, 12);
  assert.equal((await saved())[0].unit, 'hour');
  assert.ok(!JSON.stringify(await saved()).includes('token-'));
  await screenshot('enabled');
  await page.reload();
  await page.waitForSelector(disable);
  assert.equal(await page.$eval(input, el => el.value), '12');
  assert.equal(await page.$eval(panel + ' select', el => el.value), 'hour');
  await amount('9');
  assert.equal((await saved())[0].amount, 12);
  await confirm(true);
  await page.waitForFunction(selector => document.querySelector(selector)?.textContent.endsWith('0'), {}, status);
  assert.equal((await saved())[0].amount, 9);
  await page.goto(base + '/repository/77/settings?account=one&section=auto-close');
  await page.waitForSelector(input);
  assert.equal(await page.$(disable), null);
  assert.equal(await page.$eval(input, el => el.value), '30');
  await page.setViewport({ width: 340, height: 780, isMobile: true, hasTouch: true });
  for (const lang of ['en', 'fr', 'zh-CN', 'ru']) {
    await page.evaluate(value => sessionStorage.setItem('test.locale', value), lang);
    await page.goto(project + '&section=auto-close');
    await page.waitForSelector(disable);
    assert.ok(await page.$eval(panel, el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth));
    assert.ok(await page.$eval('nav button[aria-current=page]', el => el.getBoundingClientRect().right <= innerWidth));
    await screenshot('mobile-' + lang);
  }
  await page.click(disable);
  assert.deepEqual(await saved(), []);
  const count = reads.length;
  await page.reload();
  await page.waitForSelector(input);
  assert.equal(reads.length, count);
  assert.ok(reads.every(token => token === 'token-two'));
  assert.equal(writes.length, 1);
  assert.deepEqual(errors, []);
  console.log('MR auto-close settings, confirmation, account isolation and mobile layouts passed');
} catch (error) {
  await screenshot('failed');
  console.error(page.url(), await page.evaluate(() => document.body.innerText.slice(-900)), errors);
  throw error;
} finally {
  await browser.close();
}
