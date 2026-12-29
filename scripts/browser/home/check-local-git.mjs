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
  page.on('pageerror', (error) => errors.push(error.message));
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
        entries: async () => ({ ok: true, value: entries }),
        sync: async (id, op) => {
          window.operations.push([id, op.kind]);
          return {
            ok: true,
            value: {
              checkout: {
                entry: entries[id],
                branch: 'main',
                head: 'abc',
                tracking: { remote: 'origin', branch: 'main' },
                remotes: [
                  {
                    name: 'origin',
                    transport: 'web',
                    origin: 'https://git.example.org',
                    host: 'git.example.org',
                    path: 'team/demo',
                  },
                ],
              },
              dirty: id === '0',
              latest: 'abc Initial change',
              branches: [
                { name: 'main', sha: 'abc' },
                { name: 'topic', sha: 'aba', merged: true },
              ],
              upstream: {
                ahead: 0,
                behind: op.kind === 'pull' ? 0 : 1,
                sha: 'bcd',
                incoming: op.kind === 'pull' ? [] : ['bcd New change'],
              },
            },
          };
        },
      },
    };
  });
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (!url.pathname.startsWith('/git-proxy/')) return req.continue();
    const path = url.pathname.split('/api/v4')[1];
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
    await click('Local repositories');
    await page.waitForFunction(
      () =>
        document.querySelectorAll('dialog[open] article').length === 21 &&
        document.body.innerText.includes('bcd New change'),
    );
    await page.click('[aria-label="/work/repo-1"]');
    await click('Fetch · 1');
    await click('Fast-forward');
    await page.waitForFunction(() => window.operations.some(([, op]) => op === 'pull'));
    assert.deepEqual(
      await page.evaluate(() => window.operations.filter(([, op]) => op !== 'status')),
      [
        ['1', 'fetch'],
        ['1', 'pull'],
      ],
    );
    await page.click('[aria-label="/work/repo-2"]');
    await page.click('[aria-label="/work/repo-3"]');
    await click('Fetch · 3');
    await click('Fast-forward · 3');
    await click('Confirm', 'dialog[open]');
    await page.waitForFunction(
      () => window.operations.filter(([, op]) => op === 'pull').length === 4,
    );
    await click('Add folders');
    await click('Add · 1');
    await page.waitForFunction(
      () => document.querySelectorAll('dialog[open] article').length === 22,
    );
    await click('Close', 'dialog[open]');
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
