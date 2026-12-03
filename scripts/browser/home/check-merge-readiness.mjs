import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function checkHomeMergeReadiness({ page, check, screenshotDir }) {
  const filters = '.home-merge-filters';
  const scope = (label) => `.home-review-tabs button::-p-text(${label})`;
  const status = (id) => `${filters} button[data-status="${id}"]`;
  const rows = '.home-review .home-request-row';
  const waitRows = (count) => page.waitForFunction((rows, count) =>
    document.querySelectorAll(rows).length === count, { timeout: 8000 }, rows, count);
  const getCounts = () => page.$$eval(`${filters} button strong`, counts =>
    counts.map(count => Number(count.textContent)));
  const previousViewport = page.viewport();

  try {
    assert.equal(await page.$(filters), null);
    await page.locator(scope('Мои MR')).click();
    await waitRows(4);
    assert.deepEqual(await getCounts(), [4, 1, 1, 1, 1]);
    assert.ok(await page.$('.home-merge-partial'));

    await page.locator(status('ready')).click();
    await waitRows(1);
    assert.match(await page.$eval(rows, row => row.textContent), /Добавить фильтры в журнал событий/);
    await page.locator(status('approval')).click();
    await waitRows(1);
    assert.match(await page.$eval(rows, row => row.textContent), /Обновить конфигурацию проекта/);
    await page.locator(status('ci')).click();
    await waitRows(1);
    assert.match(await page.$eval(rows, row => row.textContent), /Проверить кеширование запросов/);
    check('my merge requests expose clickable readiness counts and exclude drafts from ready', true);

    await page.locator('.home-review-footer button').click();
    await waitRows(2);
    assert.deepEqual(await getCounts(), [6, 2, 1, 1, 2]);
    assert.equal(await page.$('.home-merge-partial'), null);
    assert.equal(await page.$eval(status('ci'), button => button.getAttribute('aria-pressed')), 'true');
    check('loading another page updates the counts and keeps the selected readiness filter', true);

    await page.locator('.home-command input').fill('Перенести');
    await page.waitForSelector('.home-review .home-empty-state');
    assert.deepEqual(await getCounts(), [1, 0, 0, 0, 1]);
    await page.$eval('.home-command input', input => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.locator(status('ci')).click();
    await waitRows(6);
    assert.equal(await page.$eval(`${filters} button`, button => button.getAttribute('aria-pressed')), 'true');
    check('search intersects with readiness and the selected status can be cleared', true);

    if (screenshotDir) {
      await page.setViewport({ width: 1280, height: 690 });
      await page.mouse.move(0, 0);
      const clip = await page.$eval('.home-review', panel => {
        const { x, y, width, height } = panel.getBoundingClientRect();
        const thirdRow = panel.querySelectorAll('.home-request-row')[2];
        return { x, y, width, height: thirdRow ? thirdRow.getBoundingClientRect().bottom - y : height };
      });
      await page.screenshot({ path: join(screenshotDir, 'githome-merge-readiness.png'), clip });
    }
    await page.setViewport({ width: 320, height: 760 });
    assert.ok(await page.$eval('.home-merge-summary', summary => {
      const { right } = summary.getBoundingClientRect();
      return right <= innerWidth && summary.scrollWidth <= summary.clientWidth;
    }));
    check('readiness summary wraps within the 320px dashboard', true);

    await page.locator(status('other')).click();
    await waitRows(2);
    await page.locator(scope('На моё ревью')).click();
    await waitRows(2);
    assert.equal(await page.$(filters), null);
    await page.locator(scope('Мои MR')).click();
    await waitRows(6);
    check('the reviewer tab hides readiness filters and returning resets the selection', true);
  } catch (error) {
    check('merge readiness on the home page', false, error.stack ?? String(error));
  } finally {
    if (await page.$(filters)) await page.locator(scope('На моё ревью')).click();
    if (previousViewport) await page.setViewport(previousViewport);
  }
}
