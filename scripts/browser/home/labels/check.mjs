import assert from 'node:assert/strict';
import { checkPlanning } from '../navigation/planning.mjs';
import * as fixture from './fixture.mjs';
const { state } = fixture;
await checkPlanning(
  'labels',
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
    await open();
    await visible(row(1, 'edit'));
    assert.equal(await page.$(row(11, 'edit')), null);
    assert.equal(await page.$(row(3)), null);
    await screenshot('list-en');
    await fill(search, 'unexpected result');
    await visible(row(2));
    assert.equal(await page.$(row(1)), null);
    await page.focus(search);
    await page.keyboard.down('Control');
    await press('a');
    await page.keyboard.up('Control');
    await press('Backspace');
    await click(row(11, 'details'));
    await click(row(11, 'subscribe'));
    await ready();
    assertWrite('POST', '/projects/77/labels/11/subscribe');
    await click(row(11, 'parent'));
    await visible(row(11, 'edit'));
    await visible(row(11, 'subscribe') + '[aria-pressed=false]');
    await click(row(11, 'toggle'));
    await ready();
    assertWrite('POST', '/groups/8/labels/11/subscribe');
    await click(action('back'));
    await visible(row(11, 'subscribe') + '[aria-pressed=true]');
    await click(row(11, 'toggle'));
    await ready();
    assertWrite('POST', '/projects/77/labels/11/unsubscribe');
    assert.ok(state.group[0].subscribed);
    console.log(
      '✓ Inherited labels, search and independent project and group subscriptions',
    );
    await click(action('add'));
    await fill(field('label-name'), 'bug');
    await visible(dialog + ' .gh-error');
    await visible(submit + ':disabled');
    await fill(field('label-name'), 'new::triage');
    await fill(field('label-color'), '#abc');
    await visible(submit + ':disabled');
    await fill(field('label-color'), '#AABBDD');
    await fill(field('label-priority'), '0');
    await fill(field('label-description'), 'Manual review');
    await screenshot('create');
    await click(submit);
    await ready();
    assertWrite('POST', '/projects/77/labels', {
      name: 'new::triage',
      color: '#aabbdd',
      description: 'Manual review',
      priority: 0,
    });
    await click(row(91, 'edit'));
    await fill(field('label-name'), 'triage');
    await click(field('label-archive'));
    await click(submit);
    await ready();
    assertWrite('PUT', '/projects/77/labels/91', {
      new_name: 'triage',
      archived: true,
      priority: null,
    });
    await visible(row(91));
    await click(row(91, 'edit'));
    await click(field('label-archive'));
    await click(submit);
    await ready();
    assertWrite('PUT', '/projects/77/labels/91', {
      color: '#aabbdd',
      archived: false,
    });
    await click(row(91, 'details'));
    await click(row(91, 'delete'));
    await fill(field('confirm-label'), 'Triage');
    await visible(submit + ':disabled');
    await fill(field('confirm-label'), 'triage');
    state.locked = true;
    const before = state.writes.length;
    await click(submit);
    await visible(dialog + ' [role=alert]');
    assert.equal(state.writes.length, before);
    state.locked = false;
    await click(action('refresh'));
    await visible(row(91, 'delete'));
    await click(row(91, 'delete'));
    await fill(field('confirm-label'), 'triage');
    await click(submit);
    await ready();
    assertWrite('DELETE', '/projects/77/labels/91');
    await gone(row(91));
    console.log(
      '✓ Planner create, edit, priority 0, archive, unarchive, lock check and typed deletion',
    );
    await page.focus(search);
    await page.keyboard.down('Control');
    await press('a');
    await page.keyboard.up('Control');
    await press('Backspace');
    await page.select(picker, 'active');
    await click(row(4, 'details'));
    await click(row(4, 'promote'));
    await screenshot('promotion');
    await visible(submit + ':disabled');
    await fill(field('confirm-label'), 'documentation');
    await click(submit);
    await ready();
    assertWrite('PUT', '/projects/77/labels/4/promote');
    await visible(row(4));
    assert.equal(await page.$(row(4, 'edit')), null);
    await click(action('back'));
    await gone(dialog);
    await visible('[data-manage-labels]:focus');
    await open(true);
    await click(action('add'));
    await fill(field('label-name'), 'group-only');
    assert.equal(await page.$(field('label-priority')), null);
    await click(submit);
    await ready();
    assertWrite('POST', '/groups/8/labels', {
      name: 'group-only',
      color: '#326bd8',
    });
    await click(row(92, 'edit'));
    await fill(field('label-description'), 'Group notes');
    await click(submit);
    await ready();
    assertWrite('PUT', '/groups/8/labels/92', { description: 'Group notes' });
    await click(row(92, 'details'));
    assert.equal(await page.$(row(92, 'promote')), null);
    await click(row(92, 'delete'));
    await fill(field('confirm-label'), 'group-only');
    await click(submit);
    await ready();
    assertWrite('DELETE', '/groups/8/labels/92');
    console.log(
      '✓ Project promotion verified in both scopes and group-only CRUD',
    );
    state.level = 10;
    await open();
    await visible(row(2, 'subscribe'));
    assert.equal(await page.$(action('add')), null);
    assert.equal(await page.$(row(2, 'edit')), null);
    await click(row(2, 'subscribe'));
    await ready();
    assertWrite('POST', '/projects/77/labels/2/unsubscribe');
    state.level = 15;
    const writes = state.writes.length;
    await open(false, true);
    await click(row(1, 'details'));
    const issues = new URL(await page.$eval(row(1) + ' a', (a) => a.href));
    assert.equal(issues.pathname, '/platform/portal/-/issues');
    assert.equal(issues.searchParams.get('label_name[]'), 'workflow::review');
    await click(row(1) + ' [data-related-mrs]');
    await visible('dialog.resource-prompt[open]');
    await press('Escape');
    await gone('dialog.resource-prompt[open]');
    assert.equal(
      await page.$eval(parent + ' [name=name]', (el) => el.value),
      'Unsaved project',
    );
    await click('[data-manage-labels]');
    await click(row(1, 'details'));
    await click(row(1) + ' [data-related-mrs]');
    await click('dialog.resource-prompt[open] button.gh-btn-danger');
    await page.waitForFunction(
      () =>
        new URL(location.href).searchParams.get('labels') ===
        'workflow::review',
    );
    assert.equal(new URL(page.url()).searchParams.get('account'), 'test');
    await open(true);
    await click(row(11, 'details'));
    await click(row(11) + ' [data-related-mrs]');
    await page.waitForFunction(
      () =>
        new URL(location.href).searchParams.get('labels') === 'team::design',
    );
    assert.equal(new URL(page.url()).searchParams.get('tab'), 'merge-requests');
    await gone(parent);
    console.log(
      '✓ Filtered issue links, project and group MR navigation with unsaved settings',
    );
    for (const lang of ['en', 'ru', 'fr', 'zh-CN']) {
      await page.setViewport({ width: 320, height: 650, hasTouch: true });
      await theme(['ru', 'fr'].includes(lang) ? 'dark' : 'light');
      await page.evaluate(
        (lang) => localStorage.setItem('githome.language', lang),
        lang,
      );
      await open();
      await click(row(13, 'details'));
      await visible(row(13, 'parent'));
      assert.equal(await page.$(row(13) + ' img'), null);
      await screenshot('list-' + lang + '-mobile');
      await click(row(1, 'edit'));
      await fill(field('label-name'), 'Draft');
      await screenshot('form-' + lang);
      await press('Escape');
      await visible(action('discard'));
      await click(action('discard'));
      await visible(row(1, 'edit'));
    }
    assert.equal(state.writes.length, writes);
    assert.deepEqual(errors, []);
    console.log(
      '✓ Guest access, safe text rendering and discard at 320px in four languages',
    );
  },
);
