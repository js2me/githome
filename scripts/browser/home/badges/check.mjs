import assert from 'node:assert/strict';
import { mockProxy } from '../../mock-proxy.mjs';
import { checkPlanning } from '../navigation/planning.mjs';
import * as fixture from './fixture.mjs';
const { state, host } = fixture;
const base = process.env.BASE ?? 'http://localhost:1420';
await checkPlanning(
  'badges',
  fixture,
  async ({
    page,
    errors,
    dialog,
    parent,
    search,
    picker,
    field,
    action,
    row,
    submit,
    visible,
    gone,
    click,
    fill,
    press,
    theme,
    screenshot,
    open,
    ready,
    assertWrite,
  }) => {
    const name = field('badge-name');
    const confirm = field('confirm-badge');
    const check = field('badge-confirmed');
    const image = field('badge-image');
    const load = dialog + ' [data-badge-load]';
    const external = [];
    await mockProxy(page, '*://images.example.test/*', (request) => {
      external.push({
        url: request.url(),
        method: request.method(),
        headers: request.headers(),
      });
      return request.respond({
        status: 200,
        contentType: 'image/svg+xml',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="92" height="20"><rect width="92" height="20" fill="#326950"/><text x="8" y="14" fill="white" font-size="12">Build passed</text></svg>',
      });
    });
    await page.goto(base + '/repository/77');
    await click('[data-badge-summary-id="1"]');
    await visible(row(1, 'load'));
    assert.equal(await page.$(parent), null);
    assert.equal(external.length, 0);
    assert.equal(
      await page.$eval(row(1) + ' a', (el) => el.href),
      'https://' + host + '/platform/portal',
    );
    await click(load);
    await visible(row(1, 'image'));
    assert.equal(external.length, 1);
    assert.equal(
      external[0].url,
      'https://images.example.test/status.svg?p=77',
    );
    assert.equal(external[0].method, 'GET');
    for (const key of ['cookie', 'private-token', 'authorization', 'referer'])
      assert.equal(external[0].headers[key], undefined);
    assert.equal(
      await page.$eval(row(1, 'image'), (el) => el.src.startsWith('blob:')),
      true,
    );
    await screenshot('preview');
    await click(row(3, 'details'));
    assert.equal(await page.$(row(3, 'load')), null);
    assert.equal(await page.$(row(3, 'edit')), null);
    assert.equal(
      await page.$eval(dialog, (el) => el.innerHTML.includes('hidden_example')),
      false,
    );
    console.log(
      '✓ Overview opens the selected badge, omits sensitive links and loads images only on request without credentials',
    );
    await open();
    await visible(row(8));
    assert.equal(await page.$(row(7, 'edit')), null);
    assert.ok(
      state.reads.some(
        (href) => new URL(href).searchParams.get('page') === '2',
      ),
    );
    await page.select(picker, 'inherited');
    await gone(row(1));
    await fill(search, 'quality');
    await click(row(7, 'details'));
    await click(row(7, 'parent'));
    await visible(row(7, 'edit'));
    await click(action('back'));
    await visible(row(7, 'parent'));
    assert.equal(await page.$eval(search, (el) => el.value), 'quality');
    await click(action('add'));
    await click('[data-badge-preset=pipeline]');
    const link_url =
      'https://' + host + '/%{project_path}/-/commits/%{default_branch}';
    const image_url = 'https://images.example.test/status.svg?id=%{project_id}';
    assert.equal(
      await page.$eval(image, (el) => el.value),
      'https://' +
        host +
        '/%{project_path}/badges/%{default_branch}/pipeline.svg',
    );
    await fill(image, 'javascript:alert(1)');
    await visible(dialog + ' .gh-error');
    await visible(submit + ':disabled');
    await fill(image, 'https://images.example.test/status.svg?id=');
    await press('End');
    await click(dialog + ' summary');
    await click(dialog + ' [data-placeholder=project_id]');
    await click(dialog + ' summary');
    await click(dialog + ' [data-badge-preview]');
    await visible(load);
    assert.deepEqual(state.previews, [{ link_url, image_url }]);
    assert.equal(external.length, 1);
    await visible(submit + ':disabled');
    await click(check);
    await fill(name, 'CI');
    await visible(submit + ':disabled');
    await click(check);
    await screenshot('create');
    await click(submit);
    await ready();
    assertWrite('POST', '/projects/77/badges', {
      name: 'CI',
      link_url,
      image_url,
    });
    await click(row(91, 'edit'));
    await fill(name, 'CI status');
    await click(check);
    await click(submit);
    await ready();
    assertWrite('PUT', '/projects/77/badges/91', { name: 'CI status' });
    await fill(search, 'images.example.test');
    await click(row(2, 'details'));
    await click(row(2, 'delete'));
    await fill(confirm, '2');
    await visible(submit + ':disabled');
    await fill(confirm, '#2');
    await click(submit);
    await ready();
    assertWrite('DELETE', '/projects/77/badges/2');
    await gone(row(2));
    console.log(
      '✓ Pagination, inherited badges, templates, placeholder preview, confirmation and project CRUD',
    );
    await open(true);
    await click(action('add'));
    await click('[data-badge-preset=release]');
    await click(check);
    await click(submit);
    await ready();
    assertWrite('POST', '/groups/8/badges', {
      name: 'Latest release',
      link_url: 'https://' + host + '/%{project_path}/-/releases',
      image_url: 'https://' + host + '/%{project_path}/-/badges/release.svg',
    });
    await click(row(92, 'edit'));
    await fill(name, 'Shared release');
    await click(check);
    await click(submit);
    await ready();
    assertWrite('PUT', '/groups/8/badges/92', { name: 'Shared release' });
    await click(row(92, 'delete'));
    await fill(confirm, 'shared release');
    await visible(submit + ':disabled');
    await fill(confirm, 'Shared release');
    await screenshot('delete');
    await click(submit);
    await ready();
    assertWrite('DELETE', '/groups/8/badges/92');
    await gone(row(92));
    const before = state.writes.length;
    await fill(search, 'images.example.test');
    await click(row(7, 'edit'));
    await fill(name, 'Different name');
    await click(check);
    state.level = 10;
    await click(submit);
    await visible(dialog + ' [role=alert]');
    await visible(submit + ':disabled');
    await click(action('refresh'));
    await click(action('discard'));
    await visible(row(7));
    assert.equal(await page.$(action('add')), null);
    assert.equal(await page.$(row(7, 'edit')), null);
    console.log('✓ Owner group CRUD and revoked write access');
    await open(true);
    await visible(row(7));
    assert.equal(await page.$(action('add')), null);
    await click(action('back'));
    await visible(parent + ' [data-manage-labels]');
    await visible(parent + ' [data-manage-milestones]');
    await gone(parent + ' [data-section=edit]');
    await press('Escape');
    await gone(parent);
    await fill('.group-tree-search input[type=search]', 'Portal');
    await visible('.group-tree-results [title="platform/portal"]');
    await click('[data-badge-summary-id="7"]');
    await visible(row(7, 'load'));
    await open();
    await visible(row(1));
    assert.equal(await page.$(action('add')), null);
    assert.equal(await page.$(row(1, 'edit')), null);
    console.log(
      '✓ Guest group search, planning navigation and read-only badges in both overviews',
    );
    state.level = 40;
    for (const lang of ['en', 'ru', 'fr', 'zh-CN']) {
      await page.setViewport({ width: 320, height: 650, hasTouch: true });
      await theme(['ru', 'fr'].includes(lang) ? 'dark' : 'light');
      await page.evaluate(
        (lang) => localStorage.setItem('githome.language', lang),
        lang,
      );
      await open();
      await click(row(8, 'details'));
      await visible(row(8, 'load'));
      await screenshot('list-' + lang);
      await click(row(1, 'edit'));
      await fill(name, 'Draft');
      await screenshot('editor-' + lang);
      await press('Escape');
      await click(action('discard'));
      await visible(row(1));
    }
    assert.equal(state.writes.length, before);
    assert.equal(external.length, 1);
    assert.deepEqual(errors, []);
    console.log('✓ 320px, four languages, long titles and discard protection');
  },
);
