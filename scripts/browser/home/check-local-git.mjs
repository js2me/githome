import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  page.setDefaultTimeout(15000);
  await page.setViewport({ width: 1366, height: 900 });
  await page.evaluateOnNewDocument(() => {
    const account = {
      id: 'test',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://git.example.org',
    };
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
    const entries = Array.from({ length: 21 }, (_, i) => ({
      connectionId: 'test',
      projectId: 77,
      id: String(i),
      path: '/work/repo-' + i,
    }));
    window.operations = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    });
    const branches = new Map();
    window.externalHeads = {};
    const removed = new Set();
    const updated = new Set();
    window.githomeDesktop = {
      platform: 'linux',
      localCopies: {
        pickCopies: async (connectionId) => ({
          ok: true,
          value: ['git.example.org', 'wrong.example.org'].map((host, i) => ({
            entry: { id: 'picked-' + i, path: '/picked/' + i, projectId: 0, connectionId },
            branch: 'main',
            head: 'abc',
            tracking: null,
            remotes: [
              {
                name: 'origin',
                transport: 'web',
                host,
                origin: 'https://' + host,
                path: 'team/demo',
              },
            ],
          })),
        }),
        registerCopy: async (id, projectId, connectionId) => {
          if (id !== 'picked-0' || projectId !== 77 || connectionId !== 'test')
            throw Error('Incorrect match');
          const value = { id: String(entries.length), connectionId, projectId, path: '/picked/0' };
          entries.push(value);
          return { ok: true, value };
        },
        entries: async () => ({ ok: true, value: entries.filter((e) => !removed.has(e.id)) }),
        inspect: async (id) => ({
          ok: true,
          value: {
            entry: entries[id],
            branch: branches.get(id) ?? 'main',
            head: window.externalHeads[id] ?? (updated.has(id) ? 'bcd' : 'abc'),
            tracking: null,
            remotes: [],
          },
        }),
        files: async () => ({ ok: true, value: ['README.md'] }),
        forget: async (id) => {
          removed.add(id);
          return { ok: true };
        },
        sync: async (id, op) => {
          window.operations.push([id, op.kind]);
          if (op.kind === 'status') await window.statusGate?.promise;
          if (op.kind === 'pull') {
            await window.pullGate?.promise;
            updated.add(id);
          }
          if (op.kind === 'switch' || op.kind === 'create') branches.set(id, op.branch);
          const fork = id === window.forkId;
          const branch = fork ? 'feature/current' : (branches.get(id) ?? 'main');
          return {
            ok: true,
            value: {
              checkout: {
                entry: entries[id],
                branch,
                head: window.externalHeads[id] ?? (updated.has(id) ? 'bcd' : 'abc'),
                tracking: branch === 'main' || fork ? { remote: 'origin', branch } : null,
                remotes:
                  id === window.noRemote
                    ? []
                    : [
                        {
                          name: 'origin',
                          transport: 'web',
                          origin: 'https://git.example.org',
                          host: 'git.example.org',
                          path: fork ? 'alice/demo' : 'team/demo',
                        },
                      ],
              },
              dirty: id === '0',
              latest: 'abc Initial change',
              branches: [
                { name: 'main', sha: 'abc', merged: fork },
                ...(fork
                  ? [
                      { name: 'release', sha: 'abc', merged: true },
                      { name: branch, sha: 'bcd', merged: false },
                    ]
                  : []),
                ...(op.kind === 'delete' ? [] : [{ name: 'topic', sha: 'aba', merged: true }]),
                ...Array.from({ length: 26 }, (_, n) => ({ name: 'feature/' + n, sha: 'def' })),
              ],
              upstream:
                branch === 'main' || fork
                  ? {
                      ahead: 0,
                      behind: updated.has(id) ? 0 : 1,
                      sha: 'bcd',
                      incoming: updated.has(id) ? [] : ['bcd New change'],
                    }
                  : null,
            },
          };
        },
      },
    };
  });
  let projectChecks = 0;
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (!url.pathname.startsWith('/git-proxy/')) return req.continue();
    const path = url.pathname.split('/api/v4')[1];
    if (path === '/projects/77') projectChecks++;
    const project = {
      id: 77,
      name: 'demo',
      path_with_namespace: 'team/demo',
      web_url: 'https://git.example.org/team/demo',
      default_branch: 'main',
    };
    const data =
      path === '/user'
        ? { id: 1, username: 'test', name: 'Test' }
        : path === '/projects/alice%2Fdemo'
          ? {
              ...project,
              id: 88,
              path_with_namespace: 'alice/demo',
              default_branch: 'release',
              forked_from_project: { id: 77 },
            }
          : path === '/projects/77' || path === '/projects/team%2Fdemo'
            ? project
            : path?.endsWith('projects')
              ? [
                  project,
                  {
                    ...project,
                    id: 78,
                    name: 'old',
                    path_with_namespace: 'team/old',
                    archived: true,
                  },
                ]
              : [];
    return req.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  });
  await page.goto(base);
  const click = async (label, scope = 'body') => {
    await page.waitForFunction(
      (text, root) =>
        [...document.querySelectorAll(root + ' button')].some(
          (b) => !b.disabled && b.innerText.trim() === text,
        ),
      {},
      label,
      scope,
    );
    await page.evaluate(
      (text, root) =>
        [...document.querySelectorAll(root + ' button')]
          .find((b) => !b.disabled && b.innerText.trim() === text)
          .click(),
      label,
      scope,
    );
  };
  try {
    const visible = (selector) => page.waitForSelector(selector, { visible: true });
    const absent = (selector) => page.waitForSelector(selector, { hidden: true });
    const rows = (n) =>
      page.waitForFunction(
        (count) => document.querySelectorAll('[data-git-row]').length === count,
        {},
        n,
      );
    const operations = (kind) =>
      page.evaluate(
        (expected) => window.operations.filter(([, op]) => op === expected).map(([id]) => id),
        kind,
      );
    const idle = () => visible('.git-source button:enabled');
    const open = (id, selector = '[data-git-detail]') =>
      page.click('[data-git-row="' + id + '"] ' + selector);

    await visible('[data-open-git]');
    await page.keyboard.down('Control');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Control');
    await rows(21);
    await idle();
    assert.equal(new URL(page.url()).pathname, '/local-repositories');
    assert.equal(new URL(page.url()).searchParams.get('account'), 'test');
    assert.equal((await operations('status')).length, 21);
    assert.equal(await page.$('dialog[open]'), null);
    assert.ok(
      (await page.$$eval(
        '[data-git-row]',
        (els) => els.filter((el) => el.getBoundingClientRect().bottom < innerHeight).length,
      )) >= 10,
    );
    assert.equal(await page.$('[data-git-pull]'), null);
    await open(3, '.git-branch-link');
    await visible('#git-inspector[open] .git-branch-tools');
    assert.ok(
      await page.$eval('.git-detail-content', (node) => {
        node.scrollTop = 500;
        return node.scrollTop > 0;
      }),
    );
    await open(4, '.git-branch-link');
    await page.waitForFunction(
      () =>
        document.activeElement?.id === 'git-detail-title' &&
        document.activeElement.innerText.includes('repo-4'),
    );
    assert.equal(await page.$eval('.git-detail-content', (node) => node.scrollTop), 0);
    await page.keyboard.press('Escape');
    await absent('#git-inspector[open]');
    assert.ok(await page.$('[data-git-row="4"] .git-branch-link:focus'));
    await page.click('[data-git-filter=incoming]');
    await page.click('[aria-label="/work/repo-1"]');
    assert.equal(await page.$eval('thead input', (el) => el.indeterminate), true);
    await page.click('[aria-label="Rescan disk"]');
    await idle();
    assert.equal(await page.$eval('[aria-label="/work/repo-1"]', (el) => el.checked), true);
    await page.click('[data-git-fetch]');
    await visible('[data-git-pull]:enabled');
    await page.click('.git-actions fieldset button');
    await page.waitForFunction(() => window.copied);
    const lines = (await page.evaluate(() => window.copied)).split('\n');
    assert.equal(lines.length, 2);
    assert.equal(JSON.parse(lines[1]).directory, '/work/repo-1');
    assert.ok(JSON.parse(lines[1]).fetchedAt);
    assert.equal(lines.join('').includes('fixture'), false);
    const beforeVisit = (await operations('status')).length;
    await page.type('.git-search input', 'repo-');
    await page.click('th.git-col-name button');
    await page.click('th.git-col-name button');
    await open(1, '.git-branch-link');
    await visible('#git-inspector .git-branch-tools input');
    await page.type('#git-inspector .git-branch-tools input', 'feature/');
    await page.$eval('.git-detail-content', (node) => {
      node.scrollTop = 500;
    });
    const tableTop = await page.$eval('.git-table-wrap', (node) => node.scrollTop);
    assert.ok(tableTop > 0);
    await page.click('#git-inspector [data-git-files]');
    await visible('section[aria-label="Local files"] [title="/work/repo-1"]');
    await page.click('[data-open-git]');
    await idle();
    await visible('#git-inspector[open] [data-git-files]:focus');
    await page.waitForFunction(
      (top) => document.querySelector('.git-table-wrap')?.scrollTop === top,
      {},
      tableTop,
    );
    assert.equal(await page.$eval('.git-detail-content', (node) => node.scrollTop), 500);
    assert.equal(await page.$eval('.git-branch-tools input', (el) => el.value), 'feature/');
    assert.equal(await page.$eval('.git-search input', (el) => el.value), 'repo-');
    assert.ok(await page.$('th.git-col-name[aria-sort=descending]'));
    assert.ok(await page.$('[data-git-filter=incoming][aria-pressed=true]'));
    assert.ok(await page.$('[aria-label="/work/repo-1"]:checked'));
    await visible('[data-git-pull]:enabled');
    assert.equal((await operations('status')).length, beforeVisit + 21);
    assert.deepEqual(await operations('fetch'), ['1']);
    await page.keyboard.press('Escape');
    await absent('#git-inspector[open]');
    assert.ok(await page.$('[data-git-row="1"] .git-branch-link:focus'));
    await open(1, '.git-shortcuts button');
    await visible('section[aria-label="Local files"] [title="/work/repo-1"]');
    await page.evaluate(() => {
      window.externalHeads['1'] = 'new-head';
      window.statusGate = Promise.withResolvers();
    });
    await page.click('[data-open-git]');
    await visible('.git-source button:disabled');
    assert.equal(
      await page.$('[data-git-pull]'),
      null,
      'Never offer stale checks during a disk scan',
    );
    await page.evaluate(() => {
      window.statusGate.resolve();
      delete window.statusGate;
    });
    await idle();
    await visible('[data-git-row="1"] .git-shortcuts button:focus');
    assert.equal(await page.$('#git-inspector[open]'), null);
    assert.equal(
      await page.$('[data-git-pull]'),
      null,
      'External HEAD changes require a fresh fetch',
    );
    assert.equal((await operations('status')).length, beforeVisit + 42);
    assert.deepEqual(await operations('fetch'), ['1']);
    await page.evaluate(() => {
      delete window.externalHeads['1'];
    });
    await page.click('th.git-col-name button');
    await page.click('.git-search input');
    await page.keyboard.press('Escape');
    await page.click('[aria-label="Rescan disk"]');
    await idle();
    await page.click('[data-git-fetch]');
    await visible('[data-git-pull]:enabled');
    await open(1);
    await visible('#git-inspector[open] .git-commit');
    assert.ok((await page.$eval('#git-inspector', (el) => el.innerText)).includes('New change'));
    await click('Fast-forward', '#git-inspector');
    await visible('.git-modal[open]');
    await page.setViewport({ width: 960, height: 780 });
    await page.waitForFunction(() => matchMedia('(width < 1080px)').matches);
    await page.keyboard.down('Control');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Control');
    await visible('.git-modal:modal');
    assert.equal(await page.$('#git-inspector:modal'), null);
    await page.keyboard.press('Escape');
    await absent('.git-modal[open]');
    await visible('#git-inspector:modal');
    await page.setViewport({ width: 1366, height: 900 });
    await page.waitForSelector('#git-inspector[open]:not(:modal)');
    assert.deepEqual(await operations('pull'), []);
    await click('Fast-forward', '#git-inspector');
    await click('Fast-forward', '.git-modal[open]');
    await idle();
    assert.deepEqual(await operations('fetch'), ['1', '1']);
    assert.deepEqual(await operations('pull'), ['1']);
    await absent('#git-inspector[open]');
    await rows(20);
    assert.equal(await page.$('[aria-label="Clear selection"]'), null);
    assert.ok(await page.$eval('.git-screen', (n) => n.innerText.includes('Selection cleared.')));
    assert.ok(await page.$eval('.git-actions fieldset button', (n) => n.innerText.includes('20')));

    await page.click('[data-git-filter=changes]');
    await rows(1);
    await page.click('thead input');
    await page.click('[data-git-fetch]');
    await idle();
    assert.equal(await page.$('[data-git-pull]'), null, 'dirty repositories cannot be pulled');
    await page.click('[data-git-filter=incoming]');
    await rows(20);
    await page.click('thead input');
    await page.type('.git-search input', 'repo-2');
    await rows(2);
    const beforeBatch = projectChecks;
    await page.click('[data-git-fetch]');
    await idle();
    assert.equal(projectChecks - beforeBatch, 1, 'Check once per GitLab project within a batch');
    assert.deepEqual(await operations('fetch'), ['1', '1', '0', '2', '20']);
    await page.click('[data-git-pull]');
    await visible('.git-modal[open] li');
    assert.equal((await page.$$('.git-modal[open] li')).length, 2);
    await click('Fast-forward', '.git-modal[open]');
    await idle();
    assert.deepEqual(await operations('pull'), ['1', '2', '20']);
    await rows(0);
    await click('Clear filters');
    await rows(21);
    assert.equal(await page.$$eval('tbody input:checked', (els) => els.length), 0);
    await page.click('th.git-col-behind button');
    await page.waitForSelector('th.git-col-behind[aria-sort=descending]', { timeout: 2000 });

    await open(2, '.git-branch-link');
    await visible('#git-inspector [aria-label="Delete merged local branch · topic"]');
    assert.equal(
      await page.$eval('#git-inspector .git-merged', (n) => n.innerText),
      'Merged into main',
    );
    await page.click('#git-inspector [aria-label="Delete merged local branch · topic"]');
    await visible('.git-modal[open]');
    assert.ok(
      await page.$eval('.git-modal[open]', (n) => n.innerText.includes('Merged into main')),
    );
    assert.deepEqual(await operations('delete'), []);
    await click('Delete', '.git-modal[open]');
    await idle();
    assert.deepEqual(await operations('delete'), ['2']);
    await click('New branch', '#git-inspector');
    await page.type('#git-inspector [name=branch]', 'feature/new');
    await click('Create and switch', '#git-inspector');
    await idle();
    assert.deepEqual(await operations('create'), ['2']);
    await click('Switch', '#git-inspector');
    await click('Switch', '.git-modal[open]');
    await idle();
    assert.deepEqual(await operations('switch'), ['2']);
    await page.click('#git-inspector [aria-label=Close]');
    await click('Add folders');
    await visible('.git-modal[open]');
    assert.equal((await page.$$('.git-modal[open] input:disabled')).length, 1);
    await click('Add · 1', '.git-modal[open]');
    await rows(22);
    await idle();

    await page.setViewport({ width: 320, height: 640 });
    await open(21);
    await visible('#git-inspector:modal');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.click('#git-inspector [data-git-files]');
    await visible('section[aria-label="Local files"] [title="/picked/0"]');
    await page.goBack();
    await idle();
    await visible('#git-inspector:modal [data-git-files]:focus');
    assert.equal(await page.$eval('#git-detail-title', (el) => el.innerText), '0');
    await click('Remove from list', '#git-inspector');
    await visible('.git-modal[open]');
    await click('Remove from list', '.git-modal[open]');
    await rows(21);
    await absent('#git-inspector[open]');
    await page.setViewport({ width: 1366, height: 900 });
    await page.evaluate(() => {
      window.pullGate = Promise.withResolvers();
    });
    await page.click('[data-git-fetch]');
    await idle();
    await page.click('[data-git-pull]');
    await visible('.git-modal[open] li');
    assert.equal((await page.$$('.git-modal[open] li')).length, 17);
    await click('Fast-forward', '.git-modal[open]');
    await page.waitForFunction(
      () => window.operations.filter(([, op]) => op === 'pull').length === 6,
    );
    await page.click('.workbench-tab-home');
    await visible('.home-projects');
    await page.click('[data-open-git]');
    await visible('.git-screen');
    assert.ok(await page.$('.git-source button:disabled'));
    await page.evaluate(() => window.pullGate.resolve());
    await idle();
    await page.waitForFunction(() => document.body.innerText.includes('Updated 17 of 17'));
    assert.ok(await page.$eval('.git-source', (el) => el.innerText.includes('Fetched 21 of 21')));
    assert.ok(await page.$('th.git-col-behind[aria-sort=descending]'));
    assert.deepEqual(
      (await operations('pull')).map(Number).sort((a, b) => a - b),
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    await page.click('[aria-label="/work/repo-19"]');
    await open(19);
    await page.click('#git-inspector [data-git-files]');
    await visible('section[aria-label="Local files"] [title="/work/repo-19"]');
    await page.evaluate(() => window.githomeDesktop.localCopies.forget('19'));
    await page.click('[data-open-git]');
    await idle();
    await rows(20);
    await absent('#git-inspector[open]');
    await visible('.git-search input:focus');
    assert.ok(await page.$eval('.git-screen', (el) => el.innerText.includes('Selection cleared.')));
    assert.equal(await page.$$eval('tbody input:checked', (els) => els.length), 0);
    await page.evaluate(() => {
      window.noRemote = '18';
      window.forkId = '17';
    });
    await page.click('[aria-label="Rescan disk"]');
    await idle();
    await visible('[data-git-row="18"] [data-state="missingRemote"]');
    await page.click('[aria-label="/work/repo-18"]');
    await visible('[data-git-fetch]:disabled');
    await open(18, '.git-branch-link');
    await visible('#git-inspector[open] .git-detail-warning');
    assert.ok(
      await page.$eval('#git-inspector', (el) =>
        el.innerText.includes('Check the URL for “origin”'),
      ),
    );
    assert.equal(await page.$('#git-inspector [aria-label^="Delete merged"]'), null);
    assert.equal(await page.$('[data-git-pull]'), null);
    await page.keyboard.press('Escape');
    await absent('#git-inspector[open]');
    await page.click('[aria-label="Clear selection"]');
    await page.click('[aria-label="/work/repo-17"]');
    await page.click('[data-git-fetch]');
    await idle();
    await open(17, '.git-branch-link');
    await visible('#git-inspector [aria-label="Delete merged local branch · topic"]');
    for (const name of ['main', 'release', 'feature/current'])
      assert.equal(
        await page.$('#git-inspector [aria-label="Delete merged local branch · ' + name + '"]'),
        null,
      );
    await page.click('#git-inspector [aria-label="Delete merged local branch · topic"]');
    await visible('.git-modal[open]');
    assert.ok(
      await page.$eval('.git-modal[open]', (n) =>
        n.innerText.includes('Merged into feature/current'),
      ),
    );
    await page.keyboard.press('Escape');
    await absent('.git-modal[open]');
    await page.click('#git-inspector [aria-label=Close]');
    await page.click('.workbench-tab-home');
    await page.waitForFunction(() =>
      document.querySelector('.home-projects')?.innerText.includes('demo'),
    );
    assert.ok(!(await page.$eval('.home-projects', (e) => e.innerText)).includes('team/old'));
    await page.click('button[aria-label="Settings"]');
    await click('Appearance', 'dialog[open]');
    await page.waitForSelector(
      'section[aria-labelledby="settings-appearance"] input[type="checkbox"]',
    );
    await page.evaluate(() =>
      [...document.querySelectorAll('label')]
        .find((l) => l.innerText.includes('Show archived projects'))
        .click(),
    );
    await page.waitForFunction(() =>
      document.querySelector('.home-projects')?.textContent.includes('team/old'),
    );
    assert.equal(
      await page.evaluate(() => localStorage.getItem('githome.showArchivedProjects')),
      'true',
    );
    assert.deepEqual(errors, []);
    console.log('Local Git overview and project visibility passed');
  } catch (error) {
    console.error(errors, await page.evaluate(() => document.body.innerText.slice(0, 1000)));
    throw error;
  }
} finally {
  await browser.close();
}
