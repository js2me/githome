import { setTimeout as pause } from 'node:timers/promises';
import { card } from './fixture.mjs';

async function shortcut(page, key) {
  await page.keyboard.down('Control');
  await page.keyboard.press(key);
  await page.keyboard.up('Control');
}

async function palette(page, type) {
  await shortcut(page, 'k');
  const result = await type('.command-palette[open] input', 'session project');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.command-palette[open]', { hidden: true });
  return result;
}

export async function measureHomePalette(page, type) {
  await page.waitForSelector('.workbench-main');
  await pause(500);
  return palette(page, type);
}

export async function measureReviewFields(page, type) {
  const text = 'check this change again';
  const open = async (selector) => {
    // Some line actions are visually hidden until hover.
    await page
      .locator(selector)
      .map((button) => {
        button.click();
        return true;
      })
      .wait();
  };
  const tab = (name) => open(`.mr-overview-segments button::-p-text(${name})`);
  const draft = async (title, kind) => {
    const root = `${card} [data-review-draft="${kind}"]`;
    await open(`${card} button[title="${title}"]`);
    const result = await type(`${root} textarea`, text);
    await open(`${root} button::-p-text(Cancel)`);
    return result;
  };

  const fields = { palette: await palette(page, type) };
  await tab('Chat');
  fields.chat = await type('[data-ai-mr-chat] textarea', text);
  await tab('Discussion');
  fields.general = await type(
    'textarea[placeholder^="Write a general comment"]',
    text,
  );
  await tab('Description');

  await page.$eval(card, (el) =>
    el.scrollIntoView({ block: 'start', behavior: 'instant' }),
  );
  await pause(400);
  await open(`${card} button[aria-label="Edit comment"]`);
  fields.edit = await type(`${card} article textarea`, text);
  await open(`${card} article button::-p-text(Cancel)`);
  fields.file = await draft('File comment', 'file');
  fields.line = await draft('Add a comment', 'line');
  await open(`${card} .git-diff-ai-button`);
  fields.inlineChat = await type(
    `${card} [data-ai-diff-thread] textarea`,
    text,
  );

  fields.tree = await type('.changes-file-tree__search-input', 'feature-254');
  await page.waitForSelector(
    '.changes-file-tree__nav [title$="feature-254/index.ts"]',
  );
  await page.keyboard.press('Escape');
  await pause(200);

  await shortcut(page, 'f');
  fields.search = await type('.git-diff-find-bar input', 'const line443');
  // 443 and 4430–4439 on both sides of the patch.
  await page.waitForFunction(
    () =>
      document.querySelector('.git-diff-find-status')?.innerText.trim() ===
        '1 / 22' &&
      document.querySelector('.git-diff-search-mark--active')?.textContent ===
        'const line443',
  );
  return fields;
}
