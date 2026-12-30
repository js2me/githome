import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const screenshots = process.env.GITHOME_SCREENSHOTS;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

function desktop(lang) {
  const account = {
    id: 'test',
    provider: 'gitlab',
    gitToken: 'fixture',
    gitlabUrl: 'https://git.example.org',
  };
  localStorage.setItem('githome.language', lang);
  localStorage.setItem(
    'githome:connections',
    JSON.stringify({ items: [account], activeId: account.id }),
  );
  const root = '/projects/отдел разработки';
  const entry = (id, name = id) => ({
    id,
    connectionId: 'test',
    projectId: 0,
    path: root + '/' + name,
  });
  const copy = (entry, project, host = 'git.example.org') => ({
    entry,
    head: 'c'.repeat(40),
    branch: 'main',
    tracking: null,
    remotes: [{ name: 'origin', transport: 'web', host, origin: 'https://' + host, path: project }],
  });
  const checkouts = [
    copy(entry('web', 'client/web-ui'), 'team/client'),
    copy(entry('v2', 'client/feature-42'), 'team/client'),
    copy(entry('other', 'backend/api'), 'team/private', 'other.example.org'),
    copy(entry('missing', 'backend/archived'), 'team/missing'),
    copy(entry('docs', 'documentation'), 'team/docs'),
    ...Array.from({ length: 21 }, (_, i) =>
      copy(
        entry('utility-' + i, 'tools/repository-' + i + (i === 0 ? '-' + 'd'.repeat(110) : '')),
        'tools/repository-' + i,
      ),
    ),
  ];
  const state = (window.discovery = { mode: 'all', scans: [], registered: [], entries: [] });
  const ok = (value) => ({ ok: true, value: structuredClone(value) });
  window.githomeDesktop = {
    platform: 'linux',
    localCopies: {
      entries: async () => ok(state.entries),
      pickCopies: async () => {
        throw Error('Unexpected direct selection');
      },
      findCopies: async (...args) => {
        state.scans.push(args);
        return ok(
          state.mode === 'cancel'
            ? null
            : {
                root,
                checkouts: state.mode === 'empty' ? [] : checkouts,
                skipped: 1,
                limited: false,
              },
        );
      },
      registerCopy: async (...args) => {
        state.registered.push(args);
        const [id, projectId, connectionId] = args;
        const item = checkouts.find((c) => c.entry.id === id);
        const saved = { ...item.entry, id: 'saved-' + id, projectId, connectionId };
        state.entries.push(saved);
        return ok(saved);
      },
      sync: async (id, op) => {
        if (op.kind !== 'status') throw Error('Unexpected operation');
        return ok({
          checkout: copy(
            state.entries.find((e) => e.id === id),
            'team/client',
          ),
          latest: 'ccccccc Fix formatting',
          dirty: false,
          upstream: null,
          branches: [],
        });
      },
    },
  };
}

async function verify(lang, width) {
  const page = await browser.newPage();
  let pause;
  const errors = [],
    lookups = [];
  const dialog = '.git-picker[open]';
  const choose = '[data-find-copies]';
  const verify = dialog + ' [data-discovery-confirm=verify]';
  const save = dialog + ' [data-discovery-confirm=save]';
  const all = dialog + ' [data-discovery-all]';
  const row = (id) => dialog + ' [data-discovery-id="' + id + '"] input';
  const search = dialog + ' [data-discovery-search]';
  const click = (selector) => page.locator(selector).click();
  const visible = (selector) => page.waitForSelector(selector, { visible: true });
  const hidden = (selector) => page.waitForSelector(selector, { hidden: true });
  const selected = () =>
    page.$$eval('.git-picker[open] [data-discovery-id]:has(input:checked)', (rows) =>
      rows.map((item) => item.dataset.discoveryId),
    );
  const shot = async (name) => {
    if (!screenshots) return;
    await mkdir(join(screenshots, 'discovery'), { recursive: true });
    await page.screenshot({
      path: join(screenshots, 'discovery', lang + '-' + width + '-' + name + '.webp'),
    });
  };
  const fit = async () => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(
      await page.$$eval(
        '.git-header, .git-picker[open], .git-picker[open] .gh-dialog-body, .git-picker[open] footer, .git-add-menu',
        (nodes) =>
          nodes
            .filter(
              (el) =>
                el.scrollWidth > el.clientWidth + 1 ||
                el.getBoundingClientRect().left < -1 ||
                el.getBoundingClientRect().right > innerWidth + 1,
            )
            .map((el) => el.className),
      ),
      [],
    );
  };
  const mode = (value) =>
    page.evaluate((v) => {
      window.discovery.mode = v;
    }, value);
  try {
    await page.setViewport({ width, height: width < 600 ? 660 : 850 });
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(45000);
    page.on('pageerror', (error) => errors.push(error.message));
    await page.evaluateOnNewDocument(desktop, lang);
    await mockProxy(page, base + '/git-proxy/*', async (req) => {
      const url = new URL(req.url());
      const path = url.pathname.split('/api/v4')[1] ?? '';
      if (
        req.method() !== 'GET' ||
        req.url().includes('fixture') ||
        decodeURIComponent(req.url()).includes('/projects/отдел')
      ) {
        errors.push('Unexpected request ' + req.method() + ' ' + path);
      }
      const json = (data, status = 200) =>
        req.respond({
          status,
          contentType: 'application/json',
          body: JSON.stringify(data),
        });
      if (/^\/projects\/[^/]+%2F/i.test(path)) {
        const name = decodeURIComponent(path.slice('/projects/'.length));
        lookups.push(name);
        if (pause) await pause.promise;
        if (name === 'team/client')
          return json({ id: 77, name: 'client', path_with_namespace: name });
        if (name !== 'team/missing') errors.push('Unexpected lookup ' + name);
        return json({}, 404);
      }
      if (path === '/user') return json({ id: 1, username: 'test', name: 'Test' });
      return json([]);
    });
    await page.goto(base + '/local-repositories?account=test');
    await visible(choose);
    await mode('cancel');
    await click(choose);
    await page.waitForFunction(() => window.discovery.scans.length === 1);
    await visible(choose);
    assert.equal(await page.$(dialog), null);
    await mode('empty');
    await click(choose);
    await visible(verify + ':disabled');
    await fit();
    await page.keyboard.press('Escape');
    await hidden(dialog);
    await mode('all');
    await click(choose);
    await visible(verify + ':enabled');
    await visible(row('other') + ':disabled');
    assert.equal((await selected()).length, 25);
    assert.equal(await page.$eval(dialog + ' strong', (item) => item.textContent), 'client/web-ui');
    assert.deepEqual(lookups, []);
    await fit();
    await shot('preview');
    await click(all);
    await visible(verify + ':disabled');
    await page.type(search, 'CLIENT');
    await click(all);
    assert.deepEqual(await selected(), ['web', 'v2']);
    await page.locator(search).fill('archived');
    await visible(dialog + ' footer [role=status]');
    await click(row('missing'));
    assert.deepEqual(lookups, []);
    if (lang === 'ru' && width > 600) {
      pause = Promise.withResolvers();
      await click(verify);
      await visible('[data-discovery-stop]');
      await page.waitForFunction(() =>
        document.querySelector('[data-discovery-progress]')?.textContent.includes('0/3'),
      );
      await page.keyboard.press('Escape');
      await visible(verify + ':enabled');
      pause.resolve();
      pause = undefined;
      assert.deepEqual(await selected(), ['missing']);
      assert.deepEqual(await page.evaluate(() => window.discovery.registered), []);
      lookups.length = 0;
    }
    await click(verify);
    await visible(save + ':enabled');
    assert.deepEqual([...lookups].sort(), ['team/client', 'team/missing']);
    assert.deepEqual(await selected(), ['web', 'v2']);
    assert.ok(await page.$(row('missing') + ':disabled'));
    assert.deepEqual(await page.evaluate(() => window.discovery.registered), []);
    await fit();
    await shot('checked');
    await click('[data-discovery-back]');
    await visible(verify + ':enabled');
    assert.deepEqual(await selected(), ['web', 'v2', 'missing']);
    assert.ok(await page.$eval(all, (el) => el.indeterminate));
    await click(row('missing'));
    await click(verify);
    await visible(save + ':enabled');
    await click(row('web'));
    await click(save);
    await hidden(dialog);
    await visible('[data-git-row="saved-v2"]');
    assert.deepEqual(await page.evaluate(() => window.discovery.registered), [['v2', 77, 'test']]);
    await click('[data-add-options]:enabled');
    await visible(choose);
    await fit();
    await shot('menu');
    await click(choose);
    await visible(verify + ':enabled');
    assert.ok(await page.$(row('v2') + ':disabled'));
    assert.equal((await selected()).length, 24);
    await page.keyboard.press('Escape');
    await hidden(dialog);
    assert.deepEqual(lookups.sort(), ['team/client', 'team/client', 'team/missing']);
    assert.deepEqual(await page.evaluate(() => window.discovery.scans), Array(4).fill(['test']));
    assert.deepEqual(errors, []);
    console.log(
      'Local folder discovery, filtered verification and registration passed',
      lang,
      width,
    );
  } catch (error) {
    console.error(
      errors,
      lookups,
      page.url(),
      (await page.evaluate(() => document.body.innerText)).slice(0, 1300),
    );
    await shot('error');
    throw error;
  } finally {
    pause?.resolve();
    await page.close();
  }
}

try {
  for (const [lang, width] of [
    ['ru', 1360],
    ['en', 320],
    ['fr', 320],
    ['zh-CN', 320],
    ['ru', 320],
  ]) {
    await verify(lang, width);
  }
} finally {
  await browser.close();
}
