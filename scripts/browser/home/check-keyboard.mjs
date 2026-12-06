import assert from 'node:assert/strict';

const requests = '.home-review .home-request-open';
const projects = '.home-project-row';

export async function checkHomeKeyboard({ page, check }) {
  try {
    await page.waitForFunction(
      (requests, projects) =>
        [requests, projects].every(selector => document.querySelectorAll(selector).length >= 2),
      { timeout: 8000 }, requests, projects,
    );
    const initialUrl = page.url();
    assert.ok(await page.evaluate(() => document.activeElement === document.body));

    const pressAndCheckFocus = async (key, rows, index) => {
      await page.keyboard.press(key);
      const focusedIndex = await page.$$eval(rows, items => items.indexOf(document.activeElement));
      assert.equal(focusedIndex, index, `${key} should focus ${rows} at index ${index}`);
    };

    await pressAndCheckFocus('ArrowRight', projects, 0);
    await page.evaluate(() => document.activeElement.blur());

    for (const [key, rows, index] of [
      ['ArrowDown', requests, 0],
      ['ArrowUp', requests, 0],
      ['ArrowDown', requests, 1],
      ['ArrowUp', requests, 0],
      ['ArrowDown', requests, 1],
      ['ArrowRight', projects, 0],
      ['ArrowDown', projects, 1],
      ['ArrowUp', projects, 0],
      ['ArrowDown', projects, 1],
      ['ArrowLeft', requests, 1],
      ['ArrowRight', projects, 1],
      ['ArrowLeft', requests, 1],
    ]) {
      await pressAndCheckFocus(key, rows, index);
    }
    await page.focus('.workbench-tab-home[aria-current="page"]');
    await pressAndCheckFocus('ArrowDown', requests, 0);
    assert.equal(page.url(), initialUrl);
    check('dashboard arrows move focus within and between merge requests and projects', true);

    for (const [selector, value] of [
      ['.home-command input', 'MR'],
      ['.home-project-search input', 'alpha'],
    ]) {
      await page.type(selector, value);
      try {
        await page.$eval(selector, input => input.setSelectionRange(1, 1));
        for (const [key, position] of [['ArrowLeft', 0], ['ArrowRight', 1]]) {
          await page.keyboard.press(key);
          assert.ok(await page.$eval(selector, (input, position) =>
            document.activeElement === input && input.selectionStart === position, position),
          `${key} should move the caret in ${selector}`);
        }
        await page.keyboard.press('ArrowDown');
        assert.ok(await page.$eval(selector, input => document.activeElement === input));
      } finally {
        await page.$eval(selector, input => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '');
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.blur();
        });
      }
    }
    check('dashboard search fields keep their native arrow behavior', true);
  } catch (error) {
    check('dashboard keyboard navigation', false, error.stack ?? String(error));
  }
}
