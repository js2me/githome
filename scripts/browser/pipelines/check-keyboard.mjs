import assert from 'node:assert/strict';
import { checkPipelineLoading } from './check-loading.mjs';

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
    await checkPipelineLoading({ page, base, check });
    await page.setViewport({ width: 1280, height: 350 });
    await page.goto(`${base}/repository/1/pipelines`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.pipeline-run:nth-child(2) .pipeline-open', options);
    const chain = '.pipeline-run:first-child .pipeline-stage-chain';
    const nodes = `${chain} .pipeline-stage-chain-node`;
    const overflow = `${chain} .pipeline-stage-chain-overflow`;
    await page.waitForSelector(overflow, options);
    assert.deepEqual(await page.$$eval(nodes, items => items.map(item => item.title.split(' — ')[0])),
      ['test', 'deploy-front', 'verify', 'package', '+2 (publish, notify)']);
    assert.equal(await page.$eval(overflow, node => node.textContent.trim()), '+2');
    assert.match(await page.$eval(overflow, node => node.style.background), /conic-gradient\(var\(--compact-stage-waiting\) 0% 50%, var\(--compact-stage-failed\) 50% 100%\)/);
    assert.match(await page.$eval(nodes, node => node.style.background), /conic-gradient\(var\(--compact-stage-success\) 0% 66\.666\d+%, var\(--compact-stage-manual\) 66\.666\d+% 100%\)/);
    assert.equal(await page.$eval(`${nodes}:nth-child(2)`, node => node.style.background), 'var(--compact-stage-waiting)');
    assert.match(await page.$eval(nodes, node => node.style.getPropertyValue('--stage-blend')),
      /color-mix\(in oklab, var\(--compact-stage-success\), var\(--compact-stage-manual\) 33\.333\d+%\)/);
    assert.equal(await page.$eval(overflow, node => node.style.getPropertyValue('--stage-blend')),
      'color-mix(in oklab, var(--compact-stage-waiting), var(--compact-stage-failed) 50%)');
    const outlines = await page.$$eval(nodes, items => items.map(node => getComputedStyle(node).boxShadow));
    assert.ok(outlines.every(outline => outline.includes('2px inset')));
    assert.notEqual(outlines[0], outlines[1]);
    const animations = () => page.$$eval(nodes, items =>
      items.map(node => getComputedStyle(node, '::after').animationName));
    assert.deepEqual(await animations(), ['none', 'none', 'none', 'ping', 'none']);
    assert.equal(await page.$eval(`${nodes}[data-running]`, node => getComputedStyle(node, '::after').animationDuration),
      '1s');
    const runningOverflow = '.pipeline-run:nth-child(2) .pipeline-stage-chain-overflow[data-running]';
    await page.waitForSelector(runningOverflow, options);
    assert.equal(await page.$eval(runningOverflow, node => getComputedStyle(node, '::after').animationName),
      'ping');
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    assert.deepEqual(await animations(), ['none', 'none', 'none', 'none', 'none']);
    await page.emulateMediaFeatures([]);
    await page.setViewport({ width: 390, height: 700, hasTouch: true, isMobile: true });
    await page.waitForSelector(overflow, options);
    assert.ok(await page.evaluate(() => matchMedia('(pointer: coarse)').matches));
    assert.deepEqual(await animations(), ['none', 'none', 'none', 'ping', 'none']);
    await page.waitForSelector(runningOverflow, options);
    assert.equal(await page.$eval(runningOverflow, node => getComputedStyle(node, '::after').animationName),
      'ping');
    assert.ok(await page.$$eval(nodes, items => {
      const rects = items.map(item => item.getBoundingClientRect());
      return rects.every((rect, index) =>
        rect.width === rect.height && rect.y + rect.height / 2 === rects[0].y + rects[0].height / 2 &&
        (!index || rect.x > rects[index - 1].right));
    }), 'nodes should stay circular and horizontal on mobile');
    await page.tap(chain);
    const spinner = `${dialog} [data-pipeline-job-id="700"] [role="img"] > span`;
    await page.waitForSelector(spinner, options);
    const spin = () => page.$eval(spinner, node => getComputedStyle(node).animationName);
    assert.equal(await spin(), 'spin');
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    assert.equal(await spin(), 'none');
    assert.deepEqual(await animations(), ['none', 'none', 'none', 'none', 'none']);
    await page.emulateMediaFeatures([]);
    await page.keyboard.press('Escape');
    await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
    check('touch screens animate running stages and jobs unless reduced motion is enabled', true);
    await page.setViewport({ width: 1280, height: 350 });
    await page.waitForSelector(overflow, options);
    for (const selector of [chain, '.pipeline-run:nth-child(2) .pipeline-stage-chain']) {
      assert.deepEqual(await page.$$eval(`${selector} .pipeline-stage-chain-job`, items =>
        items.map(item => [item.textContent.trim(), item.style.color])),
      [['package', 'var(--compact-stage-running)']]);
    }
    await page.click(chain);
    await page.waitForSelector(dialog, options);
    assert.match(await page.$eval(`${dialog} h2`, title => title.textContent), /#4821/);
    await page.keyboard.press('Escape');
    await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
    await page.evaluate(() => document.activeElement?.blur());
    check('the stage chain shows proportional sectors in stage order and opens its pipeline', true);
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
    await page.emulateMediaFeatures([]);
    if (viewport) await page.setViewport(viewport);
  }
}
