import assert from 'node:assert/strict';

export async function checkPipelineKeyboard({ page, base, check }) {
  const rows = '.pipeline-run .pipeline-open';
  const dialog = 'dialog[open]';
  const viewport = page.viewport();
  const options = { visible: true, timeout: 5000 };
  const expectRowFocus = async (key, index) => {
    await page.keyboard.press(key);
    const focused = await page.$$eval(rows, buttons => buttons.indexOf(document.activeElement));
    assert.equal(focused, index, `${key} should focus pipeline row ${index + 1}`);
  };

  try {
    await page.setViewport({ width: 1280, height: 350 });
    await page.goto(`${base}/repository/1/pipelines`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.pipeline-run:nth-child(2) .pipeline-open', options);
    await expectRowFocus('ArrowDown', 0);
    await expectRowFocus('ArrowUp', 0);
    await expectRowFocus('ArrowDown', 1);
    await expectRowFocus('ArrowDown', 1);
    assert.ok(await page.evaluate(() =>
      document.activeElement.matches(':focus-visible') &&
      document.activeElement.closest('.pipeline-run').getBoundingClientRect().bottom <= innerHeight + 1));
    await expectRowFocus('ArrowUp', 0);

    for (const selector of [
      '.workbench-sections [aria-current="page"]',
      '.workbench-tab-target[aria-current="page"]',
    ]) {
      await page.focus(selector);
      await expectRowFocus('ArrowDown', 0);
    }

    const filter = '.pipeline-toolbar [role="combobox"]';
    await page.focus(filter);
    await page.keyboard.press('ArrowDown');
    assert.ok(await page.$eval(filter, input => input === document.activeElement));
    await page.keyboard.press('Escape');
    check('pipeline arrows focus and scroll visible rows without overriding the filter', true);

    await page.focus(rows);
    await expectRowFocus('ArrowDown', 1);
    await page.keyboard.press('Enter');
    await page.waitForSelector(dialog, options);
    assert.ok(await page.$eval(dialog, element =>
      element.querySelector('h2')?.textContent.includes('#4818')));
    await page.keyboard.press('ArrowUp');
    assert.ok(await page.$eval(dialog, element => element.contains(document.activeElement)));
    await page.keyboard.press('Escape');
    await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
    await expectRowFocus('ArrowUp', 0);
    check('Enter opens the focused pipeline and its dialog keeps keyboard focus', true);

    const commitLink = '.pipeline-run:nth-child(2) .pipeline-meta a';
    const sha = 'previous-sha';
    assert.equal(await page.$eval(commitLink, link => link.textContent.trim()), sha.slice(0, 8));
    await Promise.all([
      page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.pathname.endsWith('/projects/1/repository/tree') &&
          url.searchParams.get('ref') === sha && response.ok();
      }, { timeout: 5000 }),
      page.click(commitLink),
    ]);
    const filesUrl = new URL(page.url());
    assert.equal(filesUrl.pathname, '/repository/1/files');
    assert.equal(filesUrl.searchParams.get('commit'), sha);
    assert.equal(await page.$(dialog), null);
    check('clicking the short pipeline SHA loads Files at the full commit SHA', true);
  } catch (error) {
    check('pipeline list navigation', false, error.stack ?? String(error));
  } finally {
    if (viewport) await page.setViewport(viewport);
  }
}
