import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { commitDiff, demoCommit } from '../../demo/versions/commits.mjs';
import { createDemoVersion } from '../../demo/versions/create.mjs';
import { demoTagPipeline, demoTagPipelineJobs, tagPipelineGraphql } from '../../demo/versions/pipelines.mjs';
import { findDemoTags } from '../../demo/versions/tags.mjs';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 420 });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('githome.language', 'ru');
    localStorage.setItem('githome:connections', JSON.stringify({
      activeId: 'versions-test',
      items: [{ id: 'versions-test', provider: 'gitlab', gitlabUrl: 'https://gitlab.example', gitToken: 'test-token' }],
    }));
  });

  const projectUrl = 'https://gitlab.example/team/demo';
  const project = { id: 77, name: 'Demo', path_with_namespace: 'team/demo', web_url: projectUrl, default_branch: 'main' };
  const sha = '8cbfa032921b16b77318a7a4c24b7f5c11806ba3';
  const makeTag = (name) => ({ name, protected: true, message: 'Tag message', commit: { id: sha, short_id: '8cbfa03' } });
  const tags = [makeTag('release/v2'), ...Array.from({ length: 19 }, (_, index) => makeTag(`v2.${index}`)), makeTag('v1')];
  const tagPipeline = demoTagPipeline(tags[0], project, 5391885);
  const releases = [{
    tag_name: 'release/v2',
    name: 'Demo release',
    description: '**Release notes**',
    released_at: '2026-12-01T00:00:00Z',
  }];
  const requests = [];
  const writes = [];
  let releaseAttempts = 0;
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));

  await mockProxy(page, '*/git-proxy/*', async (request) => {
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/git-proxy\/gitlab\.example\/api\/v4/, '');
    let body = [];
    let status = 200;
    const headers = {};

    if (request.method() === 'POST' && url.pathname.endsWith('/api/graphql')) {
      body = tagPipelineGraphql(JSON.parse(request.postData()));
    } else if (path === '/projects/77/pipelines' && url.searchParams.get('scope') === 'tags') {
      body = url.searchParams.get('ref') === tagPipeline.ref && url.searchParams.get('sha') === tagPipeline.sha
        ? [tagPipeline] : [];
    } else if (path === `/projects/77/pipelines/${tagPipeline.id}`) body = tagPipeline;
    else if (path === `/projects/77/pipelines/${tagPipeline.id}/jobs`) body = demoTagPipelineJobs(tagPipeline);
    else if (request.method() === 'POST' && ['/projects/77/repository/tags', '/projects/77/releases'].includes(path)) {
      const payload = JSON.parse(request.postData());
      writes.push({ path, payload });
      [status, body] = createDemoVersion({ path, payload, tags, releases, defaultBranch: project.default_branch });
    } else if (path === '/user') body = { id: 9, name: 'Test User', username: 'tester' };
    else if (path === '/projects/77') body = project;
    else if (path === '/projects/77/repository/tags') {
      const number = url.searchParams.get('page') ?? '1';
      requests.push(`tags:${number}`);
      const perPage = Number(url.searchParams.get('per_page'));
      const filtered = findDemoTags(tags, url.searchParams);
      body = filtered.slice((Number(number) - 1) * perPage, Number(number) * perPage);
      headers['X-Next-Page'] = Number(number) * perPage < filtered.length ? String(Number(number) + 1) : '';
    } else if (path.startsWith('/projects/77/repository/tags/')) {
      const name = decodeURIComponent(path.split('/').at(-1));
      requests.push(`tag:${name}`);
      body = tags.find((tag) => tag.name === name);
    } else if (path === '/projects/77/releases') {
      requests.push('releases');
      if (++releaseAttempts === 1) {
        status = 503;
        body = { message: 'Unavailable' };
      } else {
        body = releases.slice(0, Number(url.searchParams.get('per_page')));
      }
    } else if (path === `/projects/77/repository/commits/${sha}`) {
      body = demoCommit(tags[0], 'Test User');
    } else if (path === `/projects/77/repository/commits/${sha}/diff`) {
      body = commitDiff;
    } else if (path === '/projects/77/repository/tree') {
      body = url.searchParams.get('ref') === sha
        ? [{ id: 'nginx', name: 'nginx.conf', path: 'nginx.conf', type: 'blob', mode: '100644' }] : [];
    } else if (path === '/projects/77/repository/readme') {
      // A malformed but successful response must not reach the Markdown renderer.
      body = [];
    } else if (path.includes('/repository/')) status = 404;

    await request.respond({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });
  });

  const control = (name, role) =>
    page.locator(`::-p-aria([name=${JSON.stringify(name)}][role="${role}"])`);
  const button = (name) => control(name, 'button');
  const link = (name) => control(name, 'link');

  await page.goto(`${base}/repository/77?account=versions-test`);
  await page.waitForFunction(() => [...document.querySelectorAll('main [role="status"]')].some((node) => node.textContent === 'README не найден.'));
  assert.deepEqual(errors, []);

  await page.goto(`${base}/repository/77/merge-requests`);
  await button('Теги и релизы').click();
  await button('release/v2').wait();
  assert.deepEqual(requests, ['tags:1']);
  assert(await page.$('.workbench-sections button[title="Теги и релизы"][aria-current="page"]'));
  assert(await page.$('table tbody th button[aria-haspopup="dialog"]'));
  assert.equal(new URL(page.url()).searchParams.get('account'), 'versions-test');

  const table = 'table[aria-label="Теги"]';
  assert.equal(await page.$eval(`${table} tbody td a[href*="commit="]`,
    (anchor) => new URL(anchor.href).searchParams.get('commit')), sha);
  assert.equal(await page.$$eval(`${table} thead th`, (items) => items.length), 5);
  assert.equal(await page.$$eval(`${table} tbody tr`, (items) => items.length), 20);
  assert(!(await page.$('::-p-aria([name="Загрузить ещё"][role="button"])')));
  const pipelineSelector = 'button[aria-label*="#5391885"]';
  await page.waitForSelector(`${table} ${pipelineSelector}`);
  assert.equal(await page.$eval(`${table} ${pipelineSelector}`, (el) => el.textContent.trim()), 'Пайплайн');
  await page.click(`${table} ${pipelineSelector}`);
  await page.waitForSelector('dialog[open] .pipeline-details-tabs');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { hidden: true });
  await page.$eval(`${table} tbody tr:last-child`, (row) => row.scrollIntoView());
  await button('v1').wait();
  assert.deepEqual(requests, ['tags:1', 'tags:2']);
  const tagSearch = page.locator('input[type="search"][aria-label="Поиск тегов по имени"]');
  const rows = `${table} tbody tr`;
  const waitTags = (expected) => page.waitForFunction(
    (selector, names) => JSON.stringify([...document.querySelectorAll(selector)].map((row) => row.querySelector('th button')?.textContent)) === JSON.stringify(names),
    {}, rows, expected,
  );
  await tagSearch.fill('v1');
  await waitTags(['v1']);
  assert.equal(new URL(page.url()).searchParams.get('tagSearch'), 'v1');
  const filteredUrl = page.url();
  await button('v1').click();
  await page.waitForSelector('dialog[open] a');
  assert.equal(await page.$eval('dialog[open] h2', (node) => node.textContent.trim()), 'v1');
  assert.equal(page.url(), filteredUrl);
  await button('Закрыть').click();
  await page.waitForSelector('dialog[open]', { hidden: true });
  await waitTags(['v1']);
  assert.equal(page.url(), filteredUrl);
  await tagSearch.fill('no-such-tag');
  await page.waitForFunction(() => document.querySelector('main [role="status"]')?.textContent?.includes("Нет тегов по этому запросу"));
  await tagSearch.fill('v2.1');
  const sorted = ['v2.1', ...Array.from({ length: 9 }, (_, index) => `v2.${index + 10}`)];
  await button('Тег').click();
  await waitTags(sorted);
  assert(await page.$(`${table} th[aria-sort="ascending"]`));
  await button('Тег').click();
  await waitTags([...sorted].reverse());
  assert(await page.$(`${table} th[aria-sort="descending"]`));
  await button('Дата создания').click();
  await tagSearch.click();
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await page.waitForFunction(() => !new URL(location.href).searchParams.has('tagSearch'));

  await page.click('label:has(input[type=radio][value=releases])');
  await page.waitForSelector('[role="alert"]');
  await button('Повторить').click();
  await link('Demo release').wait();
  await page.waitForSelector('.portable-markdown strong');
  assert(await page.$(`a[href="${projectUrl}/-/releases/release%2Fv2"]`));
  assert.equal(new URL(page.url()).searchParams.get('tab'), 'releases');

  await page.reload();
  await link('Demo release').wait();
  assert.equal(new URL(page.url()).searchParams.get('account'), 'versions-test');
  await page.focus('input[type=radio][value=releases]');
  await page.keyboard.press('ArrowLeft');
  await button('release/v2').wait();
  assert(await page.$('input[type=radio][value=tags]:checked'));
  await page.keyboard.press('ArrowRight');
  await link('Demo release').wait();
  assert(await page.$('input[type=radio][value=releases]:checked'));
  const releasesUrl = page.url();
  await button('release/v2').click();
  await page.waitForSelector('dialog[open] a');
  assert.equal(await page.$eval('dialog[open] h2', (node) => node.textContent.trim()), 'release/v2');
  assert.equal(requests.at(-1), 'tag:release/v2');
  const summary = 'dialog[open] section[aria-label="Пайплайн тега"]';
  const stages = `${summary} .pipeline-stage-chain[data-size="s"] .pipeline-stage-chain-node`;
  await page.waitForSelector(`${stages}:nth-child(3)`);
  assert.deepEqual(await page.$$eval(stages, items => items.map(node => node.title.split(' — ')[0])),
    ['build', 'deploy', 'verify']);
  assert(await page.$(`${summary}[data-tone="manual"]`));
  await page.click(`${summary} ${pipelineSelector}`);
  await page.waitForSelector('dialog[open] .pipeline-details-tabs');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open] .pipeline-details-tabs', { hidden: true });
  await page.waitForSelector(summary);
  assert.equal(await page.$$eval('dialog[open]', (dialogs) => dialogs.length), 1);
  assert.equal(page.url(), releasesUrl);
  assert(!await page.$(table));
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { hidden: true });
  assert(await page.evaluate(() => document.activeElement?.textContent.trim() === 'release/v2'));
  await page.click('label:has(input[type=radio][value=tags])');
  await button('release/v2').wait();
  const field = (name) => `dialog [name="${name}"]`;
  const value = (name) => page.$eval(field(name), (control) => control.value);
  await button('Новый тег').click();
  await page.waitForSelector(field('tag'));
  assert.equal(await value('tag'), 'release/v2');
  assert.equal(await value('ref'), 'main');
  await button('Сохранить').click();
  await page.waitForSelector('dialog [role="alert"]');
  assert.equal(await value('tag'), 'release/v2');
  await page.locator(field('tag')).fill('v3.0');
  await page.locator(field('description')).fill('Tag v3');
  await button('Сохранить').click();
  await button('v3.0').wait();
  assert.deepEqual(writes.at(-1), {
    path: '/projects/77/repository/tags',
    payload: { tag_name: 'v3.0', ref: 'main', message: 'Tag v3' },
  });

  await page.click('label:has(input[type=radio][value=releases])');
  await button('Новый релиз').click();
  await page.waitForSelector(field('tag'));
  assert.equal(await value('tag'), 'release/v2');
  assert.equal(await value('name'), 'Demo release');
  assert.equal(await value('description'), '**Release notes**');
  await page.locator(field('tag')).fill('v3.0');
  await page.locator(field('name')).fill('Version three');
  await button('Сохранить').click();
  await link('Version three').wait();
  assert.deepEqual(writes.at(-1), {
    path: '/projects/77/releases',
    payload: { tag_name: 'v3.0', name: 'Version three', description: '**Release notes**', ref: 'main' },
  });
  await button('v3.0').click();
  await page.waitForSelector('dialog[open] a');
  assert.equal(await page.$eval('dialog[open] h2', (node) => node.textContent.trim()), 'v3.0');
  await page.locator('dialog[open] a[href*="commit="]').click();
  await page.waitForFunction(() => document.querySelector('main').textContent.includes('nginx.conf'));
  assert.equal(new URL(page.url()).pathname, '/repository/77/files');
  assert.equal(new URL(page.url()).searchParams.get('commit'), sha);
  assert.equal(new URL(page.url()).searchParams.get('account'), 'versions-test');
  await page.goBack();
  await button('v3.0').wait();
  assert.equal(page.url(), releasesUrl);
  assert(!await page.$('dialog[open]'));
  assert.deepEqual(errors, []);
  console.log('Tags and releases browser check passed');
} finally {
  await browser.close();
}
