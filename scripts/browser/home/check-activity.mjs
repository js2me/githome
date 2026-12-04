import assert from 'node:assert/strict';

export async function checkHomeActivity({ page, check, currentUser, secondUser, releaseHistory, pauseRefresh }) {
  const trigger = '.home-dashboard-account button[aria-haspopup="dialog"]';
  const activityTrigger = '.home-activity-trigger';
  const dialog = '.home-activity-dialog[open]';
  const waitActivity = (username, today, week, level) => page.waitForFunction(
    (trigger, username, today, week, level) => {
      const profile = document.querySelector(trigger);
      const avatar = profile?.querySelector('img');
      return profile?.textContent.includes(`@${username}`) &&
        avatar?.naturalWidth > 0 && avatar.getBoundingClientRect().width >= 32 &&
        document.querySelector('[data-activity-today]')?.textContent === String(today) &&
        document.querySelector('[data-activity-week]')?.textContent === String(week) &&
        document.querySelector('.home-activity-preview')?.children.length === 84 &&
        Boolean(document.querySelector(`.home-activity-preview [data-level="${level}"]`));
    }, { timeout: 8000 }, trigger, username, today, week, level,
  );

  try {
    await page.setViewport({ width: 1440, height: 760 });
    try {
      await waitActivity(currentUser.username, '≥2', '≥2', 2);
      assert.ok(await page.$('.home-activity-preview [data-level="pending"]'));
      check('home activity shows recent events before the delayed history page arrives', true);
    } finally {
      releaseHistory();
    }
    await waitActivity(currentUser.username, 2, 3, 2);
    assert.equal(await page.$('.home-dashboard-brand'), null);
    assert.equal(await page.$('.home-command button'), null);
    assert.ok(await page.$eval('.home-dashboard-header', header =>
      header.clientHeight <= 48 &&
      header.querySelector('.home-dashboard-search').clientWidth <= 416 &&
      getComputedStyle(header.querySelector('.home-dashboard-identity')).borderTopWidth === '0px'));
    check('home header fits in a row without profile borders or an empty submit button', true);

    const releaseRefresh = pauseRefresh();
    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await waitActivity(currentUser.username, 2, 3, 2);
      await page.click(activityTrigger);
      await page.waitForSelector(`${dialog} .home-activity-empty`);
      assert.equal(await page.$(`${dialog} .home-activity-events`), null);
      check('a reload shows cached daily counts before the events arrive', true);
    } finally {
      releaseRefresh();
    }
    const today = `${dialog} .home-activity-calendar button[aria-pressed="true"]`;
    await page.waitForSelector(`${dialog} a[href="/repository/1/merge-requests/1?account=test-conn"]`);
    await page.focus(today);
    await page.keyboard.press('ArrowUp');
    await page.waitForSelector(`${dialog} a[href="/repository/1/issues/42?account=test-conn"]`);
    await page.keyboard.press('Home');
    await page.waitForSelector(`${dialog} .home-activity-empty`);
    await page.keyboard.press('Escape');
    await page.waitForSelector(dialog, { hidden: true });
    check('activity calendar opens the selected day and links to its merge requests and issues', true);

    await page.click(trigger);
    await page.locator('.home-dashboard-account dialog[open] button[aria-label="gitlab.mock · 2"]').click();
    await waitActivity(secondUser.username, 1, 1, 1);
    check('home avatar, username and paginated activity follow the active account', true);

    await page.setViewport({ width: 320, height: 760 });
    const mobile = await page.$eval('.home-dashboard-header', header => {
      const grid = header.querySelector('.home-activity-preview').getBoundingClientRect();
      return {
        height: header.clientHeight, width: header.clientWidth, scrollWidth: header.scrollWidth,
        gridWidth: grid.width, gridRight: grid.right, viewport: innerWidth,
      };
    });
    assert.ok(mobile.height <= 100 && mobile.scrollWidth <= mobile.width &&
      mobile.gridWidth > 0 && mobile.gridRight <= mobile.viewport, JSON.stringify(mobile));
    check('home profile and activity fit at 320px', true);

    await page.click(activityTrigger);
    await page.locator(`${dialog} a[href="/repository/1?account=second-conn"]`).click();
    await page.waitForFunction(() =>
      location.pathname === '/repository/1' &&
      new URLSearchParams(location.search).get('account') === 'second-conn');
    check('activity links open the project under the active account', true);

    await page.locator('.workbench-brand').click();
    await page.locator('.home-command input').fill('group/alpha!1');
    await page.locator('.home-command-go').click();
    await page.waitForFunction(() =>
      location.pathname === '/repository/1/merge-requests/1' &&
      new URLSearchParams(location.search).get('account') === 'second-conn');
    check('compact jump field opens a GitLab reference from its inline button', true);
  } catch (error) {
    const state = await page.evaluate((trigger) => {
      const profile = document.querySelector(trigger);
      const avatar = profile?.querySelector('img');
      return {
        profile: profile?.textContent,
        avatar: [avatar?.naturalWidth, avatar?.getBoundingClientRect().width],
        summary: document.querySelector('.home-activity')?.textContent,
      };
    }, trigger);
    check('home profile and activity', false, `${JSON.stringify(state)}\n${error.stack ?? String(error)}`);
  }
}
