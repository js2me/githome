import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const fixture = {
  branch: 'feature/сравнение+веток/preview-incoming-changes-before-updating-the-local-repository',
  long: 'src/часть/repository/local/compare/changes/metadata/resolve-upstream-revision-between-branches.ts',
  last: 'f'.repeat(40),
  from: '76ae21c9'.repeat(5),
  to: 'f480c55d'.repeat(5),
};

function mockDesktop({ branch, long, last, from, to }) {
  const account = {
    id: 'test',
    provider: 'gitlab',
    gitToken: 'fixture',
    gitlabUrl: 'https://git.example.org',
  };
  localStorage.setItem('githome.language', 'en');
  localStorage.setItem(
    'githome:connections',
    JSON.stringify({ items: [account], activeId: 'test' }),
  );
  const names = ['desktop-client', 'mobile', 'documentation'];
  const entries = ['incoming', 'outgoing', 'local'].map((id, i) => ({
    id,
    connectionId: 'test',
    projectId: 77,
    path: '/work/' + names[i],
  }));
  const snapshot = (id) => {
    const width = id === 'outgoing' ? 64 : 40;
    const head = from.padEnd(width, 'a');
    const active = id === 'local' ? 'local/active' : 'main';
    return {
      checkout: {
        entry: entries.find((e) => e.id === id),
        branch: active,
        head,
        tracking: id === 'local' ? null : { remote: 'origin', branch: 'release/next' },
        remotes:
          id === 'local'
            ? []
            : [
                {
                  name: 'origin',
                  transport: 'web',
                  host: 'git.example.org',
                  origin: account.gitlabUrl,
                  path: 'team/demo',
                },
              ],
      },
      dirty: id === 'local',
      latest: 'aaaaaaa 2026-12-12 Local change',
      branches: [
        { name: active, sha: head, merged: false },
        { name: branch, sha: 'd'.repeat(width), merged: false },
        { name: 'empty', sha: 'e'.repeat(width), merged: true },
      ],
      upstream:
        id === 'local'
          ? null
          : {
              sha: to.padEnd(width, 'b'),
              ahead: id === 'outgoing' ? 1 : 0,
              behind: id === 'incoming' ? 31 : 0,
              incoming: id === 'incoming' ? ['bbbbbbb 2026-12-13 Incoming change'] : [],
            },
    };
  };
  const state = (window.comparisonTest = {
    requests: [],
    reads: [],
    invalid: [],
    writes: [],
    listGate: Promise.withResolvers(),
    patchGate: Promise.withResolvers(),
  });
  const ok = (value) => ({ ok: true, value: structuredClone(value) });
  const refuse = (error) => ({ ok: false, error });
  const write = (method) => async () => {
    state.writes.push(method);
    return refuse('gitFailed');
  };
  const validate = (id, request) => {
    const { checkout, branches, upstream } = snapshot(id);
    const { expected, target, page, reverse, straight } = request;
    const correct =
      expected.entry.id === id &&
      expected.entry.path === checkout.entry.path &&
      expected.entry.connectionId === 'test' &&
      expected.entry.projectId === 77 &&
      expected.branch === checkout.branch &&
      expected.head === checkout.head &&
      JSON.stringify(expected.tracking) === JSON.stringify(checkout.tracking) &&
      typeof reverse === 'boolean' &&
      typeof straight === 'boolean' &&
      Number.isInteger(page) &&
      page >= 1 &&
      !JSON.stringify(request).includes(account.gitToken) &&
      (target.kind === 'upstream'
        ? upstream?.sha === target.sha
        : target.kind === 'branch' &&
          branches.some(
            (b) => b.name !== checkout.branch && b.name === target.name && b.sha === target.sha,
          ));
    if (!correct) state.invalid.push({ id, request });
  };
  const makeFile = (path, oldPath) => ({
    path,
    ...(oldPath ? { oldPath } : {}),
    status: oldPath ? 'renamed' : 'modified',
    a_mode: '100644',
    b_mode: '100644',
  });
  const rows = (request) =>
    request.commit
      ? [makeFile('single.ts')]
      : [
          makeFile('src/branches.ts'),
          makeFile('src/comparison.ts', 'src/review.ts'),
          ...(request.expected.entry.id === 'local' ? [makeFile(long)] : []),
          { ...makeFile('src/compare/base.ts'), status: 'added', a_mode: '0' },
          { ...makeFile('src/legacy.ts'), status: 'deleted', b_mode: '0' },
          makeFile('src/compare/dialog.tsx'),
          makeFile('src/compare/styles.css'),
          makeFile('tests/comparison.test.ts'),
          makeFile('assets/fixture.bin'),
          makeFile('README.md'),
        ];
  const titles = [
    'Keep the file selection when reopening a repository',
    'Show changes before updating the working copy',
    'Restore scroll position in the branch list',
    'Describe the source of an incoming change',
    'Use the same comparison for renamed files',
    'Handle missing branches in offline mode',
    'Highlight incoming commits',
    'Test the fast-forward confirmation',
    'Keep long filenames inside the dialog',
    'Refresh the list after switching branches',
  ];
  window.githomeDesktop = {
    platform: 'linux',
    localCopies: {
      entries: async () => ok(entries),
      sync: async (id, op) => (op.kind === 'status' ? ok(snapshot(id)) : write(op.kind)()),
      ...Object.fromEntries(
        ['registerCopy', 'forget', 'remember', 'choose', 'pickCopies'].map((name) => [
          name,
          write(name),
        ]),
      ),
      async compare(id, request) {
        validate(id, request);
        state.requests.push(structuredClone({ id, request }));
        const { expected, target, page, reverse, straight, commit } = request;
        await state.listGate?.promise;
        if (state.failList) return refuse(state.failList);
        const left = reverse ? target.sha : expected.head;
        const right = reverse ? expected.head : target.sha;
        const empty = target.name === 'empty' || (id === 'incoming' && reverse);
        const ancestor = empty ? right : id === 'local' ? 'c'.repeat(left.length) : left;
        const total = empty ? 0 : id === 'incoming' ? 31 : 1;
        const commits = Array.from({ length: total }, (_, index) => ({
          sha:
            index === 30
              ? last
              : index === 0
                ? right
                : (0x78ca101e + index * 0x10ed85).toString(16).repeat(left.length / 8),
          subject: id === 'local' ? 'Review ' + branch : titles[index % titles.length],
          author: index % 2 ? 'Maya Lee' : 'Alex Garcia',
          date: '2026-12-13',
        }));
        return ok({
          from: left,
          to: right,
          head: state.wrongHead ? left : (commit ?? right),
          base: commit ? ancestor : straight ? left : ancestor,
          total,
          commits: commits.slice((page - 1) * 30, page * 30),
          files: empty && !straight ? [] : rows(request),
        });
      },
      async compareFile(id, request, file) {
        validate(id, request);
        state.reads.push(structuredClone({ id, request, file }));
        if (
          !rows(request).some(
            (f) => f.path === file.path && f.oldPath === file.oldPath && f.status === file.status,
          )
        )
          state.invalid.push({ id, file });
        if (file.path === 'src/branches.ts') await state.patchGate?.promise;
        if (state.failFile) return refuse(state.failFile);
        if (file.path.endsWith('.bin')) return ok({ kind: 'binary' });
        if (file.oldPath)
          return ok({
            kind: 'text',
            text: [
              '@@ -1,8 +1,15 @@',
              ' import type { Revision } from "./branches";',
              '+import { findMergeBase } from "./compare/base";',
              ' ',
              '-export function compare(from: Revision, to: Revision) {',
              '+export async function compare(',
              '+  from: Revision,',
              '+  to: Revision,',
              '+  straight = false,',
              '+) {',
              '+  const base = straight ? from : await findMergeBase(from, to);',
              '   return {',
              '-    before: from.sha,',
              '+    before: base.sha,',
              '     after: to.sha,',
              '+    straight,',
              '   };',
              ' }',
              '',
            ].join('\n'),
          });
        const name = file.path === long ? 'long' : file.path.split('/').at(-1).split('.')[0];
        const mode = request.straight ? 'straight' : 'ancestor';
        const direction = request.reverse ? 'reverse' : 'forward';
        return ok({
          kind: 'text',
          text: '@@ -1 +1 @@\n-old\n+' + [name, id, mode, direction].join('_') + '\n',
        });
      },
    },
  };
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
const errors = [];
const unexpected = [];
const inspector = '#git-inspector[open]';
const dialog = 'dialog[data-local-compare][open]';
const upstream = inspector + ' [data-git-compare=upstream]';
const branches = inspector + ' .git-branch[data-current=false] [data-git-compare=branch]';
const field = (name) => dialog + ' [data-compare-' + name + ']';
const path = (name) => dialog + ' [data-compare-path="' + name + '"]';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const absent = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const capture = async (name) => {
  const dir = process.env.GITHOME_SCREENSHOTS;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: join(dir, 'local-compare-' + name + '.webp') });
};
const open = (id, button = '[data-git-detail]') => click('[data-git-row="' + id + '"] ' + button);
const lastRequest = () => page.evaluate(() => window.comparisonTest.requests.at(-1));
const waitPatch = async (marker) => {
  await page.waitForFunction(
    (scope, text) => document.querySelector(scope + ' .git-diff')?.textContent.includes(text),
    {},
    dialog,
    marker,
  );
  assert.equal((await page.$$(dialog + ' .git-diff article')).length, 1);
};
const release = (name) =>
  page.evaluate(async (key) => {
    const state = window.comparisonTest;
    state[key].resolve();
    delete state[key];
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, name);
const close = async () => {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog[data-local-compare]'));
  await visible(inspector + ' [data-git-compare]:focus');
};
const closeInspector = async () => {
  await page.keyboard.press('Escape');
  await absent(inspector);
};
const fits = async (selector) => {
  const overflow = await page.$eval(selector, (node) => {
    const rect = node.getBoundingClientRect();
    const root = document.documentElement;
    const controls = [...node.querySelectorAll('button, input')].filter((control) =>
      [...control.attributes].some(
        (attr) => attr.name.startsWith('data-compare-') || attr.name === 'data-git-compare',
      ),
    );
    return {
      page: Math.max(0, root.scrollWidth - innerWidth),
      dialog: Math.max(0, node.scrollWidth - node.clientWidth),
      outside: Math.max(0, Math.round(-rect.left), Math.round(rect.right - innerWidth)),
      clipped: controls
        .filter((control) => {
          const { width, left, right } = control.getBoundingClientRect();
          return width && (left < rect.left - 1 || right > rect.right + 1);
        })
        .map((control) => control.outerHTML.slice(0, 160)),
    };
  });
  assert.deepEqual(
    overflow,
    { page: 0, dialog: 0, outside: 0, clipped: [] },
    selector + ' must fit the viewport',
  );
};

try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.stack ?? String(error)));
  await page.setViewport({ width: 1366, height: 900 });
  await page.evaluateOnNewDocument(mockDesktop, fixture);
  await mockProxy(page, '*/git-proxy/*', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4')[1] ?? '';
    if (path.includes('/repository/') || (path && request.method() !== 'GET'))
      unexpected.push([request.method(), path]);
    const project = {
      id: 77,
      name: 'demo',
      path_with_namespace: 'team/demo',
      default_branch: 'main',
    };
    const value =
      path === '/user'
        ? { id: 1, username: 'test', name: 'Test' }
        : path === '/projects/77'
          ? project
          : path.endsWith('/projects')
            ? [project]
            : [];
    return request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(value),
    });
  });
  await page.goto(base + '/local-repositories?account=test');
  await visible('.git-source button:enabled');
  await open('incoming');
  await click(upstream);
  await visible(field('loading'));
  assert.equal(await page.$(dialog + ' .git-diff'), null);
  assert.deepEqual((await lastRequest()).request.target, { kind: 'upstream', sha: fixture.to });
  assert.equal((await lastRequest()).request.reverse, false);
  assert.equal((await lastRequest()).request.straight, false);
  assert.equal((await lastRequest()).request.page, 1);
  await release('listGate');
  await visible(path('src/comparison.ts'));
  await visible(field('loading'));
  assert.deepEqual(
    await page.evaluate(() => window.comparisonTest.reads.map((item) => item.file.path)),
    ['src/branches.ts'],
    'Only the first patch loads on open',
  );
  await click(path('src/comparison.ts'));
  await waitPatch('findMergeBase');
  await release('patchGate');
  assert.ok(
    await page.$eval(
      dialog + ' .git-diff',
      (el) =>
        el.textContent.includes('findMergeBase') && !el.textContent.includes('branches_incoming'),
    ),
  );
  await page.locator(field('search')).fill('review.ts');
  await absent(path('src/branches.ts'));
  await visible(path('src/comparison.ts'));
  await page.focus(field('search'));
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await visible(path('src/branches.ts'));
  await capture('files');
  await page.locator(field('search')).fill('branches.ts');
  await page.keyboard.press('Escape');
  await visible(path('src/comparison.ts'));
  await page.locator(field('search')).fill('review.ts');
  await page.keyboard.press('Enter');
  await visible(path('src/comparison.ts') + ':focus');
  await page.focus(field('search'));
  await page.keyboard.press('Escape');
  await visible(path('src/branches.ts'));
  await page.focus(path('src/branches.ts'));
  await page.keyboard.press('ArrowDown');
  await visible(path('src/comparison.ts') + ':focus');
  await click(path('assets/fixture.bin'));
  await waitPatch('Binary file');
  assert.equal(await page.$(dialog + ' .git-diff [aria-label="Copy diff"]'), null);
  console.log('Local comparison loads one patch at a time and ignores the late response');

  await page.evaluate(() => {
    window.comparisonTest.failFile = 'checkoutChanged';
  });
  await click(path('src/branches.ts'));
  await visible(field('error'));
  assert.equal(await page.$(dialog + ' .git-diff'), null);
  await page.evaluate(() => {
    delete window.comparisonTest.failFile;
  });
  await click(field('retry'));
  await waitPatch('branches_incoming_ancestor_forward');
  await click(field('reverse'));
  await visible(field('empty'));
  assert.equal(await page.$(dialog + ' .git-diff'), null);
  assert.equal((await lastRequest()).request.reverse, true);
  await click(field('straight'));
  await waitPatch('branches_incoming_straight_reverse');
  assert.equal((await lastRequest()).request.straight, true);
  await click(field('reverse'));
  await waitPatch('branches_incoming_straight_forward');
  await click(field('commits'));
  await visible(field('commit'));
  assert.equal((await page.$$(field('commit'))).length, 30);
  await capture('commits');
  await click(field('next'));
  const finalCommit = dialog + ' [data-compare-commit="' + fixture.last + '"]';
  await visible(finalCommit);
  assert.equal((await lastRequest()).request.page, 2);
  assert.equal((await page.$$(field('commit'))).length, 1);
  await click(field('prev'));
  await absent(finalCommit);
  assert.equal((await lastRequest()).request.page, 1);
  await click(field('next'));
  await click(finalCommit);
  await waitPatch('single_incoming_straight_forward');
  assert.equal((await lastRequest()).request.commit, fixture.last);
  assert.equal(
    await page.evaluate(() => window.comparisonTest.reads.at(-1).request.commit),
    fixture.last,
  );
  await click(field('all'));
  await visible(field('files'));
  await click(field('files'));
  await waitPatch('branches_incoming_straight_forward');
  assert.equal(
    await page.evaluate(() => window.comparisonTest.reads.at(-1).request.commit),
    undefined,
  );
  await fits(dialog);
  await close();
  await closeInspector();
  console.log('Retry, reverse, straight, paged commits and a single-commit diff passed');

  await open('outgoing');
  await page.evaluate(() => {
    window.comparisonTest.failList = 'comparisonBase';
  });
  await click(upstream);
  await visible(field('error'));
  assert.match(await page.$eval(field('error'), (node) => node.innerText), /common ancestor/i);
  assert.equal((await lastRequest()).request.reverse, true);
  assert.equal((await lastRequest()).request.target.sha.length, 64);
  await page.evaluate(() => {
    delete window.comparisonTest.failList;
  });
  await page.evaluate(() => {
    window.comparisonTest.wrongHead = true;
  });
  await click(field('retry'));
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.innerText.includes('checkout changed'),
    {},
    field('error'),
  );
  assert.equal(await page.$(dialog + ' .git-diff'), null);
  await page.evaluate(() => {
    delete window.comparisonTest.wrongHead;
  });
  await click(field('retry'));
  await waitPatch('branches_outgoing_ancestor_reverse');
  await close();
  await page.evaluate(() => {
    window.comparisonTest.listGate = Promise.withResolvers();
  });
  await click(upstream);
  await visible(field('loading'));
  await close();
  await closeInspector();
  await page.evaluate(() => {
    const state = window.comparisonTest;
    state.delayed = state.listGate;
    delete state.listGate;
  });
  await open('local', '.git-branch-link');
  await visible(branches);
  assert.equal((await page.$$(branches)).length, 2);
  assert.equal(await page.$('.git-branch[data-current=true] [data-git-compare=branch]'), null);
  await click(branches);
  await waitPatch('branches_local_ancestor_forward');
  const pendingReads = await page.evaluate(() => window.comparisonTest.reads.length);
  await release('delayed');
  assert.equal(
    await page.evaluate(() => window.comparisonTest.reads.length),
    pendingReads,
    'A late list response must not start another patch request',
  );
  assert.ok(
    await page.$eval(dialog + ' .git-diff', (el) => el.textContent.includes('branches_local')),
  );
  assert.deepEqual((await lastRequest()).request.target, {
    kind: 'branch',
    name: fixture.branch,
    sha: 'd'.repeat(40),
  });
  await close();
  const reads = await page.evaluate(() => window.comparisonTest.reads.length);
  await click(inspector + ' .git-branch:last-child [data-git-compare=branch]');
  await visible(field('empty'));
  assert.equal(await page.$(dialog + ' .git-diff'), null);
  assert.equal(await page.evaluate(() => window.comparisonTest.reads.length), reads);
  await close();
  await closeInspector();
  console.log(
    'Outgoing-only comparison, empty result and a custom local branch without tracking passed',
  );

  for (const width of [360, 320]) {
    await page.setViewport({ width, height: 670 });
    await open('local', '.git-branch-link');
    await visible(inspector + ':modal');
    await fits(inspector);
    await click(branches);
    await waitPatch('branches_local_ancestor_forward');
    if (width === 360) {
      await click(path('src/comparison.ts'));
      await waitPatch('findMergeBase');
      await capture('mobile');
    }
    await click(path(fixture.long));
    await waitPatch('long_local_ancestor_forward');
    await fits(dialog);
    await click(field('commits'));
    await visible(field('commit'));
    await fits(dialog);
    await close();
    await visible(inspector + ':modal');
    await closeInspector();
  }
  assert.deepEqual(await page.evaluate(() => window.comparisonTest.invalid), []);
  assert.deepEqual(await page.evaluate(() => window.comparisonTest.writes), []);
  assert.deepEqual(unexpected, []);
  assert.deepEqual(errors, []);
  console.log(
    'Local comparison fits 360 and 320px, with no repository writes or remote Git requests',
  );
} catch (error) {
  console.error(
    errors,
    await page.evaluate(() => ({
      page: document.body.innerText.slice(-1000),
      request: window.comparisonTest?.requests.at(-1),
      read: window.comparisonTest?.reads.at(-1),
      invalid: window.comparisonTest?.invalid,
    })),
  );
  throw error;
} finally {
  await browser.close();
}
