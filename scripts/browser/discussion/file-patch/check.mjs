import assert from 'node:assert/strict';
import { setTimeout as pause } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { createFixture, host, projectId, iid, mrApiPath, currentHead } from '../fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE || 'en';
const before = 'a'.repeat(40);
const make = (path, properties) => ({
  old_path: path,
  new_path: path,
  diff: '',
  new_file: false,
  deleted_file: false,
  renamed_file: false,
  a_mode: '100644',
  b_mode: '100644',
  added_lines: 1,
  removed_lines: 1,
  ...properties,
});
const table = [
  make('src/auth.ts', { collapsed: true }),
  make('src/session.ts', { too_large: true, old_path: 'src/user.ts', renamed_file: true }),
  make('src/notes.md', { collapsed: true, new_file: true }),
  make('src/theme.css', { too_large: true, new_file: true }),
  make('out/bundle.dat', { too_large: true, new_file: true }),
  make('data/archive.txt', { too_large: true, new_file: true }),
  make('src/expired.ts', { collapsed: true, new_file: true }),
  make('src/removed.ts', { too_large: true, deleted_file: true }),
];
const fixture = createFixture();
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const requestLog = [];
const errors = [];
const raw = [];
let retry = false;
let cancelled = false;
const gate = Promise.withResolvers();
const file = (index) => '.git-diff > article[data-nav-path="' + table[index].new_path + '"]';
const banner = (index) => file(index) + ' [data-requested-patch]';
const button = (index) => banner(index) + ' button:not([data-cancel-patch])';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const click = (selector) => page.locator(selector).click();
const text = (index, value) =>
  page.waitForFunction(
    (selector, value) => document.querySelector(selector)?.textContent.includes(value),
    {},
    file(index),
    value,
  );
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/mr-load-' + name + '.webp' });
};
let step = 'manual only';
try {
  page.setDefaultTimeout(13000);
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.setViewport({ width: 1360, height: 830 });
  await page.evaluateOnNewDocument(
    (host, lang) => {
      const account = {
        id: 'file-patch',
        provider: 'gitlab',
        gitToken: 'non-secret',
        gitlabUrl: 'https://' + host,
      };
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({ activeId: account.id, items: [account] }),
      );
      localStorage.setItem('githome.language', lang);
    },
    host,
    lang,
  );
  await mockProxy(page, '*/git-proxy/*', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.replace('/git-proxy/' + host, '');
    const json = (value) =>
      request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(value) });
    if (path.endsWith('/diff_for_path.json')) {
      const params = Object.fromEntries(url.searchParams);
      requestLog.push(params);
      const file = table.find((file) => file.new_path === params.new_path);
      if (file === table[2]) return request.respond({ status: 404, contentType: 'text/plain' });
      const diff_refs = { base_sha: before, head_sha: file === table[6] ? 'd'.repeat(40) : currentHead };
      const patch = {
        ...file,
        collapsed: false,
        diff_refs,
        highlighted_diff_lines: [
          { type: 'old', text: '-export const ready = false;', old_line: 1 },
          {
            type: 'new',
            text: '+export const ready = true;',
            new_line: 1,
            rich_text: '&lt;h1&gt;invalid&lt;/h1&gt;',
          },
        ],
      };
      return json({ diff_files: [patch] });
    }
    if (path.endsWith('/raw')) {
      const name = decodeURIComponent(path.split('/').at(-2));
      const ref = url.searchParams.get('ref');
      if (name.toLowerCase() === 'readme.md')
        return request.respond({ status: 200, contentType: 'text/plain', body: 'Session' });
      raw.push([name, ref]);
      const send = (body) => request.respond({ status: 200, contentType: 'text/plain', body });
      if (name === 'src/user.ts') return send('export const active = false;\n');
      if (name === 'src/session.ts') return send('export const active = true;\n');
      if (name === 'src/notes.md') {
        if (!retry) return request.respond({ status: 403, contentType: 'text/plain' });
        return send('# New release\n');
      }
      if (name === 'src/theme.css') {
        if (!cancelled) return gate.promise.then(() => send('stale request\n'));
        return send('html { color: teal }\n');
      }
      if (name === 'out/bundle.dat') return send('AB\0CD');
      if (name === 'data/archive.txt') return send('x\n'.repeat(21000));
      if (name === 'src/expired.ts') return send('export const exactCommit = true;\n');
      if (name === 'src/removed.ts') return send('const toRemove = 1;\n');
      return request.respond({ status: 404, contentType: 'text/plain' });
    }
    return fixture.handle({
      ...request,
      respond: (response) => {
        let value = JSON.parse(response.body.replaceAll('current-base', before));
        if (path === mrApiPath) value.changes_count = String(table.length);
        if (path === mrApiPath + '/diffs') value = table;
        if (path === mrApiPath + '/versions/41') value.diffs = table;
        if (path.endsWith('/diffs_batch.json')) value.diff_files = table;
        return json(value);
      },
    });
  });
  await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid, {
    waitUntil: 'domcontentloaded',
  });
  await visible(banner(0));
  await visible(banner(1));
  await pause(350);
  assert.deepEqual(raw, []);
  assert.deepEqual(requestLog, []);
  await page.$eval(file(0), (el) => el.scrollIntoView({ block: 'start' }));
  await screen('before');
  step = 'load GitLab single-file patch and preserve comments';
  await click(button(0));
  await text(0, 'ready = true');
  assert.equal(requestLog[0].old_path, table[0].old_path);
  assert.equal(requestLog[0].new_path, table[0].new_path);
  assert.deepEqual(raw, []);
  await page.waitForSelector(file(0) + ' .git-diff-comment-button');
  step = 'local comparison of immutable commits and renamed files';
  await click(button(1));
  await text(1, 'active = true');
  await text(1, 'active = false');
  await visible(file(1) + ' [data-local-patch]');
  assert.equal(await page.$(file(1) + ' .git-diff-comment-button'), null);
  assert.deepEqual(raw.slice().sort(), [
    ['src/session.ts', currentHead],
    ['src/user.ts', before],
  ]);
  assert.equal(requestLog.length, 1);
  await screen('loaded');
  await click(file(1) + ' .git-diff-split-toggle');
  await visible(file(1) + ' table');
  await screen('split');
  await click(file(1) + ' .git-diff-split-toggle');
  step = 'retry an unavailable new file';
  await click(button(2));
  await visible(banner(2) + ' [role=alert]');
  retry = true;
  await click(button(2));
  await text(2, 'New release');
  step = 'cancel without stale updates';
  await click(button(3));
  await visible(banner(3) + ' [data-cancel-patch]');
  for (let i = 0; i < 100 && !raw.some(([name]) => name === 'src/theme.css'); i++) await pause(25);
  assert.ok(raw.some(([name]) => name === 'src/theme.css'));
  await click(banner(3) + ' [data-cancel-patch]');
  cancelled = true;
  await click(button(3));
  await text(3, 'color: teal');
  gate.resolve();
  step = 'size, binary and stale response guards';
  await click(button(4));
  await visible(banner(4) + ' [role=alert]');
  await click(button(5));
  await visible(banner(5) + ' [role=alert]');
  await screen('limits');
  await click(button(6));
  await text(6, 'exactCommit');
  await visible(file(6) + ' [data-local-patch]');
  assert.ok(!(await page.$eval(file(6), (el) => el.innerText.includes('ready = true'))));
  await click(button(7));
  await text(7, 'toRemove');
  assert.deepEqual(raw.at(-1), ['src/removed.ts', before]);
  assert.ok(!(await page.$eval(file(3), (el) => el.innerText.includes('stale request'))));
  step = '320px';
  await page.setViewport({ width: 320, height: 740 });
  await pause(500);
  await page.$eval(file(4), (el) => el.scrollIntoView({ block: 'start' }));
  await screen('mobile');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  assert.deepEqual(errors, []);
  assert.deepEqual(fixture.writes, []);
  console.log('Passed on-demand GitLab and local patch checks, ' + lang);
} catch (error) {
  console.error(step, errors, requestLog, raw);
  await screen('failed');
  console.error(await page.evaluate(() => document.querySelector('.git-diff')?.innerText.slice(0, 900)));
  throw error;
} finally {
  gate.resolve();
  await browser.close();
}
