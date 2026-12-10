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
    const battery = '.pipeline-run:first-child .pipeline-job-battery';
    const segments = `${battery} .pipeline-job-battery-segment`;
    await page.waitForSelector(`${segments}[data-tone="neutral"]`, options);
    assert.deepEqual(await page.$$eval(segments, items =>
      items.map(item => [item.getAttribute('data-tone'), item.style.flexGrow])),
    [['success', '2'], ['manual', '1'], ['neutral', '1']]);
    const widths = await page.$$eval(segments, items => items.map(item => item.getBoundingClientRect().width));
    assert.ok(Math.abs(widths[0] - 2 * widths[1]) < 1, 'segment widths should follow job counts');
    assert.ok(Math.abs(widths[1] - widths[2]) < 1);
    assert.equal(await page.$eval(`${battery} .pipeline-job-battery-last-success`, element =>
      element.textContent.trim()), 'lint');
    assert.ok(await page.$eval(`${battery} .pipeline-job-battery-strip`, element =>
      element.getBoundingClientRect().height <= 8));
    await page.click(battery);
    await page.waitForSelector(dialog, options);
    assert.match(await page.$eval(`${dialog} h2`, title => title.textContent), /#4821/);
    await page.keyboard.press('Escape');
    await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
    await page.evaluate(() => document.activeElement?.blur());
    check('the compact job battery shows proportional segments and opens its pipeline', true);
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

    const mrPath = '/repository/1/merge-requests/156';
    const run = '.pipeline-run:has(button[aria-label="Открыть пайплайн #4821"])';
    for (const fromDialog of [true, false]) {
      await page.goto(`${base}/repository/1/pipelines`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector(`${run} .pipeline-open`, options);
      if (fromDialog) await page.click(`${run} .pipeline-open`);
      const target = fromDialog
        ? `${dialog} .pipeline-details-meta dd button`
        : `${run} .pipeline-mr-link`;
      await page.waitForSelector(target, options);
      assert.equal(await page.$eval(target, button => button.textContent.trim()), 'МР !156');
      if (fromDialog) {
        assert.equal(await page.$eval(target, button =>
          button.closest('dd').previousElementSibling.textContent.trim()), 'Источник');
        assert.equal(await page.$$(`${dialog} button[title="Открыть МР !156"]`).then(buttons => buttons.length), 1);
      }
      await page.click(target);
      await page.waitForFunction(path => location.pathname === path, { timeout: 5000 }, mrPath);
      await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
    }
    check('the MR number in the pipeline source and list opens the merge request in GitHome', true);

    await page.setViewport({ width: 1280, height: 800 });
    const trigger = 'button[aria-haspopup="dialog"]';
    const profile = '[role="dialog"][aria-label="Профиль пользователя"]';
    const destinations = [
      ['/repository/1/pipelines', `${run} .pipeline-author ${trigger}`],
      ['/repository/1/pipelines', `${dialog} .pipeline-details-meta ${trigger}`, true],
      ['/repository/1/merge-requests', `[data-mr-list-rows] ${trigger}`],
    ];
    for (const [path, selector, openDialog] of destinations) {
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      if (openDialog) {
        await page.waitForSelector(`${run} .pipeline-open`, options);
        await page.click(`${run} .pipeline-open`);
      }
      const author = openDialog || path.endsWith('/pipelines')
        ? await page.waitForSelector(selector, options)
        : (await page.waitForFunction(selector =>
          [...document.querySelectorAll(selector)].find(button => button.textContent.includes('Test User')),
        options, selector)).asElement();
      const url = page.url();
      await author.click();
      await page.waitForFunction(profile =>
        document.querySelector(`${profile} h2`)?.textContent.trim() === 'Test User',
      { timeout: 5000 }, profile).catch(async error => {
        const state = await page.evaluate(selector => ({
          triggers: [...document.querySelectorAll(selector)].slice(0, 4).map(el => [el.textContent, el.getAttribute('aria-expanded')]),
          panels: [...document.querySelectorAll('[role="dialog"]')].map(el => [el.getAttribute('aria-label'), el.textContent.slice(0, 200)]),
        }), selector);
        throw new Error(`Profile popover failed on ${path} (${selector}): ${JSON.stringify(state)}`, { cause: error });
      });
      assert.equal(page.url(), url);
      await page.keyboard.press('Escape');
      await page.waitForSelector(profile, { hidden: true, timeout: 5000 });
      if (openDialog) assert.ok(await page.$(dialog));
    }
    check('author buttons in the pipeline dialog and both lists open a profile popover', true);
  } catch (error) {
    check('pipeline list navigation', false, error.stack ?? String(error));
  } finally {
    if (viewport) await page.setViewport(viewport);
  }
}
