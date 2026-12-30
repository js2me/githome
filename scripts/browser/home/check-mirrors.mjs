import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
const errors = [];
const writes = [];
const project = {
  id: 77,
  name: 'Demo',
  path: 'demo',
  path_with_namespace: 'team/demo',
  description: '',
  visibility: 'private',
  web_url: 'https://git.example.org/team/demo',
  default_branch: 'main',
};
const group = { id: 8, name: 'Team', path: 'team', full_path: 'team', visibility: 'private' };
const push = {
  id: 4,
  url: 'ssh://git@example.net/private/remote',
  enabled: true,
  update_status: 'finished',
  only_protected_branches: true,
  keep_divergent_refs: true,
  auth_method: 'ssh_public_key',
  host_keys: [{ fingerprint_sha256: 'SHA256:fixture' }],
};
const pull = {
  id: 3,
  url: 'https://user:secret@example.net/private/pull',
  enabled: true,
  update_status: 'failed',
  only_mirror_protected_branches: true,
  mirror_trigger_builds: true,
  mirror_overwrites_diverged_branches: false,
};
const pullPath = '/projects/77/mirror/pull';
const pushPath = '/projects/77/remote_mirrors';
let rejectPush = false;
let exportStatus = 'none';
let exportDownloads = 0;
let groupArchiveReady = false;
let pullReads = 0;
try {
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.evaluateOnNewDocument(() => {
    const account = {
      id: 'test',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://git.example.org',
    };
    const other = { ...account, id: 'second', gitlabUrl: 'https://second.example.org' };
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account, other], activeId: account.id }),
    );
    // The download link is never attached, so its click cannot bubble to document.
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) window.downloaded = this.download;
      else click.call(this);
    };
  });
  await mockProxy(page, '*/git-proxy/*', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4')[1] ?? '';
    const method = request.method();
    const write = path && method !== 'GET';
    if (write) writes.push([method, path + url.search, request.postData()]);
    let data = [];
    let status = 200;
    if (path === '/user') data = { id: 1, name: 'Developer', username: 'dev' };
    if (path.endsWith('projects')) data = [project];
    if (path === '/projects/77') data = project;
    if (path === '/groups/team' || path === '/groups/8') data = group;
    if (path === '/groups') data = [group];
    if (path === pushPath) {
      if (write && rejectPush) {
        status = 422;
        data = { message: 'server-echo-secret' };
      } else
        data = [
          push,
          {
            ...push,
            id: 5,
            url: 'https://user:secret@example.net/private/repo',
            auth_method: 'password',
          },
        ];
    }
    if (path === pushPath + '/4') data = push;
    if (path === pushPath + '/4/public_key') data = { public_key: 'ssh-ed25519 ' + 'A'.repeat(90) };
    if (path === pullPath) {
      if (!write) pullReads++;
      data = pull;
    }
    if (path === '/projects/77/export') {
      if (write) exportStatus = 'queued';
      data = {
        export_status: url.pathname.includes('/second.example.org/') ? 'none' : exportStatus,
      };
    }
    if (path === '/groups/8/export' && write) status = 202;
    if (path === '/groups/8/export/download' && groupArchiveReady)
      return request.respond({
        status: 200,
        contentType: 'application/gzip',
        body: gzipSync('group archive'),
      });
    if (path.endsWith('/export/download')) {
      exportDownloads++;
      data = { message: 'not ready' };
    }
    if (path === '/projects/import' || path === '/groups/import') data = { id: 88 };
    if (path === '/projects/88/import')
      data = { import_status: 'finished', failed_relations: [{ error: 'secret' }] };
    return request.respond({
      status: path.includes('/repository/') ? 404 : status,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  });
  const dialog = 'dialog.resource-dialog[open]';
  const prompt = 'dialog.resource-prompt[open]';
  const action = dialog + ' [data-resource-action]';
  const draft = action + ' [data-mirror-draft]';
  const save = draft + ' .gh-btn-primary';
  const refresh = action + ' button.gh-btn-sm';
  const sync = draft + ' button.gh-btn-primary + button';
  const input = (name) => action + ' [name=' + name + ']';
  const visible = (selector) => page.waitForSelector(selector, { visible: true });
  const gone = (selector) => page.waitForSelector(selector, { hidden: true });
  const click = (selector) => page.locator(selector).click();
  const fill = (name, value) => page.locator(input(name)).fill(value);
  const value = (name) => page.$eval(input(name), (el) => el.value);
  const text = (selector) => page.$eval(selector, (el) => el.innerText);
  const disabled = (selector) => page.$eval(selector, (el) => el.matches(':disabled'));
  const idle = () => page.waitForSelector(dialog + ' footer button:enabled');
  const notice = (expected) =>
    page.waitForFunction(
      (selector, expected) => document.querySelector(selector)?.innerText.includes(expected),
      {},
      dialog,
      expected,
    );
  const section = async (name) => {
    await idle();
    if (page.viewport().width <= 680) await click(dialog + ' .resource-nav-trigger');
    await click(dialog + ' [data-section=' + name + ']');
  };
  const cancel = async () => {
    await visible(prompt);
    await page.keyboard.press('Escape');
    await gone(prompt);
  };
  const confirm = async () => {
    await click(prompt + ' button.gh-btn-danger');
    await gone(prompt);
    await idle();
  };
  const fits = async () =>
    assert.ok(
      await page.$eval(dialog, (node) => {
        const body = node.querySelector('.resource-body');
        return (
          node.clientWidth === node.scrollWidth &&
          body.clientWidth === body.scrollWidth &&
          node.querySelector('footer').getBoundingClientRect().bottom <= innerHeight
        );
      }),
    );
  const checkCleared = async () =>
    assert.ok(await page.evaluate(() => window.inputs.every((el) => !el.isConnected && !el.value)));
  const keepInputs = async () =>
    page.$eval(draft, (node) => {
      window.inputs = [
        ...node.querySelectorAll('[name=url], [name=mirror], [name=user], [name=password]'),
      ];
    });

  await page.setViewport({ width: 1200, height: 720 });
  await page.goto(base + '/repository/77');
  await click('main header button[aria-label="Manage project"]');
  await section('pull');
  await visible(save);
  await idle();
  assert.ok(await disabled(save));
  assert.ok(!(await disabled(sync)));
  assert.doesNotMatch(await text(dialog), /secret|private\/pull/);
  await fill('user', 'robot');
  await fill('password', 'first-token');
  await fill('url', 'https://example.net/group/repo');
  assert.equal(await value('password'), '');
  await fill('password', 'second-token');
  await fill('user', 'robot2');
  assert.equal(await value('password'), '');
  await fill('url', '');
  await fill('password', 'rotated-token');
  await page.select(input('filter'), 'pattern');
  await fill('pattern', '^release');
  await page.select(input('filter'), 'all');
  await page.select(input('filter'), 'pattern');
  assert.equal(await value('pattern'), '^release');
  assert.ok(await disabled(sync));
  await keepInputs();
  for (const trigger of [
    () => section('mirrors'),
    () => click(refresh),
    () => click(dialog + ' footer button'),
    () => click(save),
  ]) {
    await trigger();
    await cancel();
    assert.equal(await value('password'), 'rotated-token');
    assert.equal(await value('user'), 'robot2');
    assert.equal(pullReads, 1);
    assert.equal(writes.length, 0);
  }
  await click(save);
  await confirm();
  await notice('Changes saved');
  assert.deepEqual(writes.at(-1).slice(0, 2), ['PUT', pullPath]);
  assert.deepEqual(JSON.parse(writes.at(-1)[2]), {
    auth_user: 'robot2',
    auth_password: 'rotated-token',
    enabled: true,
    mirror_branch_regex: '^release',
    mirror_trigger_builds: true,
    mirror_overwrites_diverged_branches: false,
  });
  await checkCleared();
  assert.equal(await value('password'), '');
  assert.ok(await disabled(save));
  await click(sync + ' + button');
  await confirm();
  assert.deepEqual(writes.at(-1).slice(0, 2), ['POST', pullPath + '?force=true']);
  await fill('user', 'bot');
  await fill('password', 'secret');
  await keepInputs();
  await click(save);
  pull.url = 'https://example.net/private/other';
  await confirm();
  await notice('Mirror settings changed');
  assert.equal(writes.length, 2);
  assert.ok(await disabled(save));
  assert.equal(await value('password'), 'secret');
  await section('mirrors');
  await confirm();
  await checkCleared();

  const mirror = action + ' section';
  await visible(mirror);
  await idle();
  assert.doesNotMatch(await text(dialog), /secret|private\//);
  await click(mirror + ' .gh-btn-danger');
  await cancel();
  assert.equal(writes.length, 2);
  await page.setViewport({ width: 320, height: 640 });
  await click(mirror + ' [data-mirror-action=publicKey]');
  await visible(mirror + ' code');
  assert.equal(
    await page.$$eval(mirror, (sections) => sections.findIndex((n) => n.querySelector('code'))),
    0,
  );
  assert.equal(await page.$$eval(mirror + ' code', (nodes) => nodes.length), 1);
  await fits();
  await click(refresh);
  await gone(mirror + ' code');
  await click(action + ' summary');
  await fill('mirror', 'https://example.net/private/repo');
  await fill('user', 'bot');
  await fill('password', 'private-token');
  await keepInputs();
  await section('pull');
  await cancel();
  assert.equal(await value('password'), 'private-token');
  await click(refresh);
  await idle();
  assert.equal(await value('password'), 'private-token');
  rejectPush = true;
  await click(save);
  await notice('422');
  assert.doesNotMatch(await text(dialog), /server-echo-secret|private-token/);
  assert.equal(await value('password'), 'private-token');
  rejectPush = false;
  await fill('mirror', 'ssh://git@example.net/repo.git');
  assert.equal(await value('password'), '');
  await fill('hostKeys', '-----BEGIN PRIVATE KEY-----');
  await click(save);
  await notice('public SSH host keys');
  assert.equal(writes.length, 3);
  await fill('hostKeys', 'ssh-ed25519 AAAA');
  await fill('mirror', 'ssh://git@other.net/repo.git');
  assert.equal(await value('hostKeys'), '');
  await fill('mirror', 'ssh://git@example.net/repo.git');
  await fill('hostKeys', 'ssh-ed25519 AAAA');
  await fits();
  await click(save);
  await notice('Mirror added');
  await idle();
  assert.deepEqual(writes.at(-1).slice(0, 2), ['POST', pushPath]);
  assert.deepEqual(JSON.parse(writes.at(-1)[2]), {
    url: 'ssh://git@example.net/repo.git',
    enabled: false,
    auth_method: 'ssh_public_key',
    host_keys: ['ssh-ed25519 AAAA'],
    only_protected_branches: true,
    keep_divergent_refs: true,
  });
  await checkCleared();
  await click(action + ' summary');
  assert.equal(await value('mirror'), '');
  assert.ok(await disabled(save));
  await click(mirror + ' .gh-btn-danger');
  push.url = 'ssh://git@example.net/private/moved';
  await confirm();
  await notice('Mirror settings changed');
  assert.ok(await disabled(mirror + ' .gh-btn-danger'));
  assert.equal(writes.length, 4);
  await click(refresh);
  await idle();
  assert.ok(!(await disabled(mirror + ' .gh-btn-danger')));
  const edit = mirror + ' button:first-child';
  await click(edit);
  await notice('SHA256:fixture');
  assert.ok(await disabled(save));
  await fill('hostKeys', 'ssh-ed25519 BBBB');
  await click(draft + ' button:first-child');
  await cancel();
  assert.equal(await value('hostKeys'), 'ssh-ed25519 BBBB');
  await page.select(input('filter'), 'pattern');
  await fill('pattern', '^feature');
  await fits();
  await click(save);
  await cancel();
  assert.equal(await value('pattern'), '^feature');
  await click(save);
  await click(prompt + ' .gh-btn-primary');
  await notice('Changes saved');
  await idle();
  assert.deepEqual(writes.at(-1).slice(0, 2), ['PUT', pushPath + '/4']);
  assert.deepEqual(JSON.parse(writes.at(-1)[2]), {
    host_keys: ['ssh-ed25519 BBBB'],
    mirror_branch_regex: '^feature',
  });
  await visible(edit);

  await section('export');
  const start = action + ' button.gh-btn-primary';
  await click(start);
  await notice('accepted the export');
  assert.ok(await disabled(start));
  await section('pull');
  await visible(save);
  await section('export');
  assert.ok(await disabled(start));
  assert.equal(writes.length, 6);
  exportStatus = 'finished';
  await click(start + ' + button');
  await notice('finished');
  assert.ok(!(await disabled(start)));
  await click(start + ' + button + button');
  await notice('Archive unavailable');
  assert.equal(exportDownloads, 1);
  assert.equal(await page.evaluate(() => window.downloaded), undefined);
  exportStatus = 'started';
  await click(start);
  await notice('started');
  assert.ok(await disabled(start));
  assert.equal(writes.length, 6);
  await fits();
  await click(dialog + ' footer button');
  await gone(dialog);

  await page.setViewport({ width: 1200, height: 720 });
  await click('header .workbench-brand');
  await click('main .home-dashboard-account button[aria-haspopup="dialog"]');
  await click('dialog[open] button[aria-label="second.example.org"]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('account') === 'second');
  await click('.home-project-row');
  await click('main header button[aria-label="Manage project"]');
  await section('export');
  assert.ok(!(await disabled(start)));
  assert.doesNotMatch(await text(action), /Export status/);
  await click(start + ' + button');
  await notice('Export status · none');
  await click(dialog + ' footer button');
  await gone(dialog);

  await page.setViewport({ width: 320, height: 640 });
  await page.goto(base + '/group/team');
  const manageGroup = '.group-workspace button[aria-label="Manage group"]';
  await click(manageGroup);
  await section('export');
  await visible(start);
  assert.ok(!(await disabled(start)));
  assert.doesNotMatch(await text(action), /Export status/);
  const groupExports = () =>
    writes.filter(([method, path]) => method === 'POST' && path === '/groups/8/export').length;
  await click(start);
  await notice('accepted the export');
  const again = action + ' button:first-child';
  assert.equal(await text(again), 'Export again');
  assert.equal(await text(start), 'Download archive');
  await click(again);
  await cancel();
  assert.equal(groupExports(), 1);
  await click(start);
  await notice('Archive unavailable');
  await section('edit');
  await section('export');
  await click(again);
  await visible(prompt);
  assert.match(await text(prompt), /archive for team/);
  assert.equal(groupExports(), 1);
  await click(prompt + ' button.gh-btn-primary');
  await notice('accepted the export');
  assert.equal(groupExports(), 2);
  groupArchiveReady = true;
  await click(start);
  await notice('Download started');
  assert.equal(await page.evaluate(() => window.downloaded), 'team-export.tar.gz');
  assert.equal(await text(start), 'Start export');
  await fits();
  const file = input('file');
  const attach = (valid) =>
    page.$eval(
      file,
      async (node, valid) => {
        const bytes = new Blob(['contents']);
        const blob = valid
          ? await new Response(bytes.stream().pipeThrough(new CompressionStream('gzip'))).blob()
          : bytes;
        const data = new DataTransfer();
        data.items.add(
          new File([blob], 'long-'.repeat(20) + 'project.tar.gz', { type: 'application/gzip' }),
        );
        node.files = data.files;
        node.dispatchEvent(new Event('change', { bubbles: true }));
      },
      valid,
    );
  const submit = dialog + ' button[type=submit]';
  await section('actions');
  await click(action + ' [data-action=importProject]');
  await attach(false);
  await visible(action + ' [role=alert]');
  await fits();
  await section('export');
  await cancel();
  assert.equal(await page.$eval(file, (el) => el.files.length), 1);
  await fill('name', 'Imported');
  await click(action + ' label:has([name=file]) + div button');
  assert.equal(await page.$eval(file, (el) => el.files.length), 0);
  assert.equal(await value('name'), 'Imported');
  assert.equal(await value('target'), '8');
  await attach(true);
  await gone(action + ' [role=alert]');
  group.archived = true;
  await click(submit);
  await visible(dialog + ' footer [role=alert]');
  assert.equal(writes.length, 8);
  group.archived = false;
  await click(submit);
  await notice('#88');
  assert.deepEqual(writes.at(-1).slice(0, 2), ['POST', '/projects/import']);
  await click(dialog + ' .resource-body button');
  await notice('finished');
  assert.doesNotMatch(await text(dialog), /secret/);
  await click(dialog + ' footer button');
  await gone(dialog);
  await click(manageGroup);
  await section('actions');
  await click(action + ' [data-action=importGroup]');
  await fill('name', 'Imported group');
  await attach(true);
  await click(submit);
  await notice('#88');
  assert.deepEqual(writes.at(-1).slice(0, 2), ['POST', '/groups/import']);
  assert.equal(writes.length, 10);
  assert.deepEqual(errors, []);
  console.log('GitLab mirror credentials, stale data, archive workflows and 320px layout passed');
} catch (error) {
  console.error(
    await page.evaluate(() => document.querySelector('dialog.resource-dialog')?.innerText),
    errors,
  );
  throw error;
} finally {
  await browser.close();
}
