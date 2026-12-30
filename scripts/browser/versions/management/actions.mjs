import assert from 'node:assert/strict';
import { name } from './fixture.mjs';
export const dialog = 'dialog[open].version-dialog';
export const submit = dialog + ' button[type=submit]';
export const action = '[data-version-actions="' + name + '"]';
export const releaseButton = '[data-version-delete-release]';
export const tagButton = '[data-version-delete-tag]';
export function controls(page) {
  const visible = (selector) =>
    page.waitForSelector(selector, { visible: true });
  const gone = (selector) => page.waitForSelector(selector, { hidden: true });
  const click = (selector) => page.locator(selector).click();
  const read = (selector) => page.$eval(selector, (el) => el.innerText);
  const input = (field, value) =>
    page.locator(dialog + ' [name="' + field + '"]').fill(value);
  const manage = async (selector = releaseButton) => {
    await click(action);
    await visible(selector);
  };
  const save = async () => {
    await click(submit);
    await gone(dialog);
  };
  const confirm = async (button, value = name) => {
    await click(button);
    await visible(submit);
    await input('confirm', 'wrong name');
    assert.ok(await page.$eval(submit, (el) => el.disabled));
    await input('confirm', value);
    await save();
  };
  const cancel = async () => {
    await page.keyboard.press('Escape');
    await gone(dialog);
  };
  const fits = async (selector) => {
    const measurements = await page.$eval(selector, (node) => ({
      body: document.body.scrollWidth - innerWidth,
      area: node.scrollWidth - node.clientWidth,
      right: node.getBoundingClientRect().right - innerWidth,
    }));
    assert.ok(
      Object.values(measurements).every((size) => size <= 1),
      selector + ' ' + JSON.stringify(measurements),
    );
  };
  const screen = async (suffix) => {
    if (process.env.SCREENSHOT_DIR)
      await page.screenshot({
        path: process.env.SCREENSHOT_DIR + '/versions-' + suffix + '.webp',
      });
  };
  return {
    visible,
    gone,
    click,
    read,
    input,
    manage,
    save,
    confirm,
    cancel,
    fits,
    screen,
  };
}
