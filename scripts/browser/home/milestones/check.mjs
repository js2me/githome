import assert from 'node:assert/strict';
import { checkPlanning } from '../navigation/planning.mjs';
import * as fixture from './fixture.mjs';
const { state } = fixture;
await checkPlanning(
  'milestones',
  fixture,
  async ({
    page,
    errors,
    dialog,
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
    const title = field('milestone-title');
    const confirm = field('confirm-milestone');
    const date = async (name, value) =>
      page.$eval(
        field('milestone-' + name),
        (el, value) => {
          el.value = value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        },
        value,
      );
    await open();
    await visible(row(4, 'edit'));
    await visible(row(8));
    assert.equal(await page.$(row(7, 'edit')), null);
    assert.equal(await page.$(row(3)), null);
    assert.ok(
      state.reads.some(
        (href) => new URL(href).searchParams.get('page') === '2',
      ),
    );
    assert.equal(state.stats, 0);
    await page.select(picker, 'overdue');
    await visible(row(1));
    await gone(row(2));
    await page.select(picker, 'upcoming');
    await visible(row(2));
    await gone(row(1));
    await page.select(picker, 'active');
    await click(row(1, 'details'));
    await visible(row(1) + ' progress');
    assert.equal(
      await page.$eval(row(1) + ' progress', (el) => el.value / el.max),
      3 / 7,
    );
    await screenshot('project');
    await fill(search, 'team-wide');
    await visible(row(7));
    await gone(row(1));
    await click(row(7, 'details'));
    await click(row(7, 'parent'));
    await visible(row(7, 'edit'));
    await click(action('back'));
    await visible(row(7, 'parent'));
    assert.equal(await page.$eval(search, (el) => el.value), 'team-wide');
    console.log(
      '✓ Project and parent group milestones, pagination, filters and on-demand progress',
    );
    await click(action('add'));
    await fill(title, 'Platform updates');
    await visible(dialog + ' .gh-error');
    await visible(submit + ':disabled');
    await fill(title, 'Release 3.1');
    await date('start', '2030-05-04');
    await date('due', '2030-05-02');
    await visible(submit + ':disabled');
    await visible(dialog + ' [role=alert]');
    await date('due', '2030-06-02');
    await fill(field('milestone-description'), 'Public notes');
    await screenshot('edit');
    await click(submit);
    await ready();
    assertWrite('POST', '/projects/77/milestones', {
      title: 'Release 3.1',
      start_date: '2030-05-04',
      due_date: '2030-06-02',
      description: 'Public notes',
    });
    await click(row(91, 'edit'));
    await fill(title, 'Release 3.2');
    await click(dialog + ' [data-milestone-clear]');
    await click(submit);
    await ready();
    assertWrite('PUT', '/projects/77/milestones/91', {
      title: 'Release 3.2',
      start_date: null,
      due_date: null,
    });
    await click(row(91, 'state'));
    await visible(submit);
    await click(submit);
    await ready();
    assertWrite('PUT', '/projects/77/milestones/91', { state_event: 'close' });
    await click(row(91, 'state'));
    await click(submit);
    await ready();
    assertWrite('PUT', '/projects/77/milestones/91', {
      state_event: 'activate',
    });
    await click(row(91, 'promote'));
    await fill(confirm, 'release 3.2');
    await visible(submit + ':disabled');
    await fill(confirm, 'Release 3.2');
    await screenshot('promote');
    await click(submit);
    await ready();
    assertWrite('POST', '/projects/77/milestones/91/promote');
    await visible(row(99, 'parent'));
    assert.equal(await page.$(row(99, 'edit')), null);
    console.log(
      '✓ Create, validate and clear dates, close, reopen and verify group promotion',
    );
    await open(true);
    await click(action('add'));
    await fill(title, 'Bug fixes');
    const previous = state.writes.length;
    await click(submit);
    await visible(dialog + ' [role=alert]');
    assert.equal(state.writes.length, previous);
    await fill(title, 'Group release');
    await click(submit);
    await ready();
    assertWrite('POST', '/groups/8/milestones', { title: 'Group release' });
    await click(row(92, 'edit'));
    await fill(field('milestone-description'), 'Notes');
    await click(submit);
    await ready();
    assertWrite('PUT', '/groups/8/milestones/92', { description: 'Notes' });
    assert.equal(await page.$(row(92, 'promote')), null);
    await click(row(92, 'delete'));
    await fill(confirm, 'Group');
    await visible(submit + ':disabled');
    await fill(confirm, 'Group release');
    await click(submit);
    await ready();
    assertWrite('DELETE', '/groups/8/milestones/92');
    await gone(row(92));
    await click(row(7, 'details'));
    await click(row(7) + ' [data-related-mrs]');
    await page.waitForFunction(
      () =>
        new URL(location.href).searchParams.get('milestone') ===
        'Platform updates',
    );
    assert.equal(new URL(page.url()).searchParams.get('tab'), 'merge-requests');
    console.log(
      '✓ Group CRUD, descendant title conflict, exact confirmation and filtered MR navigation',
    );
    state.level = 15;
    await open();
    await click(row(1, 'edit'));
    await fill(title, 'From another session');
    const before = state.writes.length;
    state.level = 10;
    await click(submit);
    await visible(dialog + ' [role=alert]');
    await visible(submit + ':disabled');
    await click(action('refresh'));
    await click(action('discard'));
    await visible(row(1));
    assert.equal(await page.$(action('add')), null);
    assert.equal(await page.$(row(1, 'edit')), null);
    assert.equal(state.writes.length, before);
    console.log(
      '✓ Revoked Planner access blocks stale write, guest has no editing controls',
    );
    state.level = 15;
    for (const lang of ['en', 'ru', 'fr', 'zh-CN']) {
      await page.setViewport({ width: 320, height: 650, hasTouch: true });
      await theme(['ru', 'fr'].includes(lang) ? 'dark' : 'light');
      await page.evaluate(
        (lang) => localStorage.setItem('githome.language', lang),
        lang,
      );
      await open();
      await click(row(8, 'details'));
      await visible(row(8, 'parent'));
      assert.equal(await page.$(row(8) + ' img'), null);
      await screenshot('mobile-' + lang);
      await click(row(1, 'edit'));
      await fill(title, 'Draft');
      await screenshot('form-' + lang);
      await press('Escape');
      await click(action('discard'));
      await visible(row(1));
    }
    assert.equal(state.writes.length, before);
    assert.deepEqual(errors, []);
    console.log(
      '✓ 320px, long names, escaped descriptions and draft protection in four languages',
    );
  },
);
