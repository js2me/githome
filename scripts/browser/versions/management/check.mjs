import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {
  action,
  controls,
  dialog,
  releaseButton,
  submit,
  tagButton,
} from './actions.mjs';
import {
  assetsPath,
  fixture,
  name,
  releasePath,
  root,
  tagPath,
} from './fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--renderer-process-limit=2',
  ],
});
const page = await browser.newPage();
page.setDefaultTimeout(12000);
const {
  visible,
  gone,
  click,
  read,
  input,
  manage,
  save,
  confirm,
  cancel,
  fits,
  screen,
} = controls(page);
const errors = [];
const external = [];
page.on('pageerror', (error) => {
  errors.push(error.stack);
  console.error(error.stack);
});
page.on('request', (request) => {
  if (request.url().startsWith('https://cdn.example/'))
    external.push(request.url());
});
try {
  const server = await fixture(page);
  const initial = structuredClone(server.release);
  const { writes } = server;
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(base + '/repository/77/tags-and-releases');
  await visible(action);
  await manage();
  assert.equal(await page.$(tagButton), null);
  assert.match(await read(dialog), /Delete the release first/);
  assert.equal(await page.$('[data-version-asset="12"] a'), null);
  const link = await page.$eval('[data-version-asset="11"] a', (el) => [
    el.href,
    el.rel,
  ]);
  assert.deepEqual(link, [
    'https://cdn.example/app.zip',
    'noopener noreferrer',
  ]);
  await screen('overview');
  await click('[data-version-edit]');
  await input('name', 'Updated release');
  server.tag.target = 'f'.repeat(40);
  await click(submit);
  await visible(dialog + ' [role=alert]');
  assert.match(await read(dialog), /changed/);
  assert.equal(await page.$(submit), null);
  await cancel();
  assert.equal(writes.length, 0);
  await manage();
  await click('[data-version-edit]');
  await input('name', 'Updated release');
  await input('description', '  Keep spaces\nNext line');
  await screen('edit');
  await save();
  assert.deepEqual(writes, [
    {
      method: 'PUT',
      path: releasePath,
      body: {
        name: 'Updated release',
        description: '  Keep spaces\nNext line',
      },
    },
  ]);

  await click('label:has(input[type=radio][value=releases])');
  await visible(action);
  assert.match(await read('.versions-page'), /Updated release/);
  await manage();
  await click('[data-version-add-asset]');
  await input('name', 'Download');
  await input('url', 'https://cdn.example/releases/new.zip');
  await input('direct_asset_path', '/bin/../archive');
  await click(submit);
  await visible(dialog + ' [role=alert]');
  assert.equal(writes.length, 1);
  await input('direct_asset_path', '/bin/download.zip');
  await page.select(dialog + ' select[name=link_type]', 'package');
  await save();
  assert.deepEqual(writes.at(-1), {
    method: 'POST',
    path: assetsPath,
    body: {
      name: 'Download',
      url: 'https://cdn.example/releases/new.zip',
      direct_asset_path: '/bin/download.zip',
      link_type: 'package',
    },
  });
  await manage();
  assert.deepEqual(
    await page.$$eval('[data-version-asset="13"] a', (links) =>
      links.map((link) => link.href),
    ),
    [
      'https://cdn.example/releases/new.zip',
      'https://git.example/team/demo/-/releases/' +
        name +
        '/downloads/bin/download.zip',
    ],
  );
  await click('[data-version-asset="13"] [data-version-edit-asset]');
  assert.equal(
    await page.$eval(
      dialog + ' [name=direct_asset_path]',
      (input) => input.placeholder,
    ),
    '/bin/download.zip',
  );
  await input('name', 'Install');
  await save();
  assert.deepEqual(writes.at(-1), {
    method: 'PUT',
    path: assetsPath + '/13',
    body: {
      name: 'Install',
      url: 'https://cdn.example/releases/new.zip',
      link_type: 'package',
    },
  });
  await manage();
  await confirm(
    '[data-version-asset="13"] [data-version-remove-asset]',
    'Install',
  );
  assert.deepEqual(writes.at(-1), {
    method: 'DELETE',
    path: assetsPath + '/13',
    body: undefined,
  });

  await page.setViewport({ width: 320, height: 640 });
  await manage();
  await fits(dialog);
  await screen('overview-mobile');
  await click(releaseButton);
  await visible(submit);
  await fits(dialog);
  await screen('confirm-mobile');
  await input('confirm', name);
  server.allowed = 0;
  await click(submit);
  await visible(dialog + ' [role=alert]');
  await cancel();
  assert.equal(writes.length, 4);
  server.allowed = 40;
  await manage();
  await confirm(releaseButton);
  assert.deepEqual(writes.at(-1), {
    method: 'DELETE',
    path: releasePath,
    body: undefined,
  });
  assert.equal(server.removed, false);
  await gone(action);
  await click('label:has(input[type=radio][value=tags])');
  await visible(action);
  await fits('.versions-table');
  await screen('tags-mobile');
  await manage(tagButton);
  await click('[data-version-create]');
  await input('name', 'Existing tag');
  await fits(dialog);
  await screen('create-mobile');
  await save();
  assert.deepEqual(writes.at(-1), {
    method: 'POST',
    path: root + '/releases',
    body: { tag_name: name, name: 'Existing tag', description: '' },
  });
  await visible('input[type=radio][value=releases]:checked');
  await manage();
  await confirm(releaseButton);
  await gone(action);
  await click('label:has(input[type=radio][value=tags])');
  await manage(tagButton);
  await click(tagButton);
  await input('confirm', name);
  server.role = 30;
  await click(submit);
  await visible(dialog + ' [role=alert]');
  await cancel();
  assert.equal(writes.length, 7);
  server.role = 40;
  await manage(tagButton);
  await confirm(tagButton);
  assert.deepEqual(writes.at(-1), {
    method: 'DELETE',
    path: tagPath,
    body: undefined,
  });
  await gone(action);
  assert.equal(writes.length, 8);
  server.removed = false;
  server.release = initial;
  for (const [locale, label] of [
    ['ru', 'Удалить релиз'],
    ['fr', 'Supprimer la version'],
    ['zh-CN', '删除发布'],
  ]) {
    await page.goto(
      base + '/repository/77/tags-and-releases?testLocale=' + locale,
    );
    await visible(action);
    await fits('.versions-table');
    await manage();
    assert.equal(await read(releaseButton), label);
    await fits(dialog);
    await screen('mobile-' + locale);
    await click(releaseButton);
    await fits(dialog);
    await fits(dialog + ' footer');
    await screen('remove-' + locale);
    await page.keyboard.press('Escape');
    await visible(releaseButton);
    await click('[data-version-add-asset]');
    await fits(dialog);
    await fits(dialog + ' .gh-dialog-body');
  }
  assert.equal(writes.length, 8);
  await page.keyboard.press('Escape');
  await visible(releaseButton);
  await click('[data-version-edit]');
  await input('name', 'Ambiguous');
  server.missingResponse = true;
  await page.$eval(dialog + ' form', (form) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await visible(dialog + ' [role=alert]');
  assert.equal(writes.length, 9);
  assert.equal(await page.$(submit), null);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  console.log(
    'Version actions, protected tags, release and link lifecycle, 320px layout and stale-state checks passed',
  );
} catch (error) {
  await screen('failure');
  console.error((await read('body')).slice(-1100));
  throw error;
} finally {
  await browser.close();
}
