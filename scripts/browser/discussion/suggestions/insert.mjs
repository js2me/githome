import assert from 'node:assert/strict';
import { filePath } from '../fixture.mjs';
import { code, head } from './fixture.mjs';

export async function checkInsertion({ page, server, screen }) {
  const line = '[data-review-draft=line]';
  const file = '[data-review-draft=file]';
  const insert = line + ' [data-insert-suggestion]';
  const editor = line + ' textarea';
  const click = selector => page.locator(selector).click();
  const visible = selector => page.waitForSelector(selector, { visible: true });
  const gone = selector => page.waitForSelector(selector, { hidden: true });
  const cancel = async selector => {
    await page.focus(selector + ' button::-p-text(Cancel)');
    await page.keyboard.press('Enter');
    await gone(selector);
  };
  const comment = async (text, shiftKey = false) => {
    const row = await page.waitForFunction(text =>
      [...document.querySelectorAll('[data-diff-review-unit]')].find(el =>
        el.textContent.includes(text) && el.querySelector('.git-diff-comment-button'),
      ), {}, text);
    const button = await row.asElement().$('.git-diff-comment-button:not(.git-diff-ai-button)');
    await button.evaluate((el, shiftKey) => el.dispatchEvent(
      new MouseEvent('click', { bubbles: true, shiftKey }),
    ), shiftKey);
    await visible(editor);
  };
  const assertSelection = async (value, selected) => {
    assert.deepEqual(await page.$eval(editor, el => ({
      value: el.value, selected: el.value.slice(el.selectionStart, el.selectionEnd),
      focused: document.activeElement === el,
    })), { value, selected, focused: true });
  };

  await click('.git-diff > article:first-child header button::-p-text(File comment)');
  await visible(file + ' textarea');
  assert.equal(await page.$(file + ' [data-insert-suggestion]'), null);
  await cancel(file);
  await comment('skipLegacySessionChecks');
  assert.equal(await page.$(insert), null);
  await cancel(line);

  // The selection must include only the source text, preserving indentation and prose.
  await comment('const session = getSession();');
  const button = await visible(insert);
  const info = await page.accessibility.snapshot({ root: button });
  assert.equal(info?.role, 'button');
  assert.equal(info?.name, 'Suggest change');
  const intro = 'Use the cached value here.';
  await page.locator(editor).fill(intro);
  await page.focus(editor);
  await page.keyboard.down('Shift');
  await page.keyboard.press('Tab');
  await page.keyboard.up('Shift');
  assert.ok(await page.$eval(insert, el => document.activeElement === el));
  await page.keyboard.press('Enter');
  const start = intro + '\n\n```suggestion:-0+0\n';
  await assertSelection(start + code[1] + '\n```', code[1]);
  await screen('mr-suggestions-draft');
  const replacement = '  const session = getCachedSession();';
  await page.keyboard.type(replacement);
  await click(line + ' [data-add-to-review]');
  await gone(line);
  assert.equal(server.drafts.length, 1);
  const draft = server.drafts[0];
  assert.equal(draft.note, start + replacement + '\n```');
  assert.equal(draft.position.new_line, 2);
  assert.equal(draft.position.new_path, filePath);
  assert.equal(draft.position.head_sha, head);
  assert.equal(draft.position.line_range, undefined);

  // Do not offer an edit across a folded section of the file.
  await comment('const fence =');
  await comment('const delay = 10;', true);
  assert.equal(await page.$(insert), null);
  await cancel(line);

  await comment('const fence =');
  await click(insert);
  await assertSelection('````suggestion:-0+0\n' + code[3] + '\n````', code[3]);
  await cancel(line);
  assert.equal(server.comments.length, 0);

  // A comment across two added lines has its anchor on the last selected line.
  await comment('const session = getSession();');
  await comment('if (!session) return;', true);
  await click(insert);
  const source = code.slice(1, 3).join('\n');
  await assertSelection('```suggestion:-1+0\n' + source + '\n```', source);
  const change = '  const session = requireSession();';
  await page.keyboard.type(change);
  await click(line + ' button[aria-keyshortcuts]');
  await gone(line);
  assert.equal(server.comments.length, 1);
  const { position, body } = server.comments[0];
  assert.equal(body, '```suggestion:-1+0\n' + change + '\n```');
  assert.equal(position.new_path, filePath);
  assert.equal(position.head_sha, head);
  assert.equal(position.new_line, 3);
  assert.equal(position.line_range.start.new_line, 2);
  assert.equal(position.line_range.end.new_line, 3);
}
