import assert from 'node:assert/strict';
import { body, discussionPath, iid, mrApiPath } from '../fixture.mjs';
import { secondHost } from './fixture.mjs';

const thread = '[data-mr-discussion-id="91"]';
const area = thread + ' textarea';
const general = '.mr-overview-content textarea[placeholder^="Write a general comment"]';
const expand = thread + ' button.mr-discussion-toggle';
const replyText = 'Unsent reply on the first account';
const generalText = 'General comment on the first account';

export async function checkDrafts({ page, server, check, click, screen }) {
  const select = (label) => page.locator('.mr-overview-segments button::-p-text(' + label + ')').click();
  const value = (selector, text) =>
    page.waitForFunction(
      (selector, text) => document.querySelector(selector)?.value === text,
      {},
      selector,
      text,
    );
  const verify = async (reply, note) => {
    await value(area, reply);
    await value(general, note);
  };
  const fill = (selector, text) => page.locator(selector).fill(text);
  await select('Discussion');
  await fill(area, replyText);
  await click(expand + '[aria-expanded=true]');
  await page.waitForSelector(area, { hidden: true });
  await click(expand + '[aria-expanded=false]');
  await value(area, replyText);
  await fill(general, generalText);
  await select('Description');
  await select('Discussion');
  await verify(replyText, generalText);
  await page.$eval(area, (el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await screen('mr-unsent-reply');
  check('A reply and general comment survive collapsing a thread and switching panels', true);

  await page.locator('header .workbench-brand').click();
  await page.locator('main .home-dashboard-account button[aria-haspopup="dialog"]').click();
  await page.locator('dialog[open] button[aria-label="' + secondHost + '"]').click();
  await page.waitForFunction(() => new URLSearchParams(location.search).get('account') === 'secondary');
  await page.locator('header .workbench-command').click();
  await page
    .locator('dialog[open] input')
    .fill('https://' + secondHost + '/team/session/-/merge_requests/' + iid);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.body.innerText.includes('Other account review'));
  await select('Discussion');
  await verify('', '');
  await fill(area, 'Second account');
  await fill(general, 'Second comment');
  const otherTab = '.workbench-item-tab:not([data-current="true"]) .workbench-tab-target';
  await page.locator(otherTab).click();
  await verify(replyText, generalText);
  await page.locator(otherTab).click();
  await verify('Second account', 'Second comment');
  await page.locator(otherTab).click();
  await verify(replyText, generalText);
  check(
    'Two accounts keep their own drafts across workbench tabs for the same project and MR numbers',
    true,
  );

  await page.$eval('.git-diff-file', (el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  const reply = await page.waitForFunction(
    (text) => {
      const row = [...document.querySelectorAll('.git-diff-discussion')].find((el) =>
        el.innerText.includes(text),
      );
      return row && [...row.querySelectorAll('button')].find((button) => button.innerText === 'Reply');
    },
    {},
    body.current,
  );
  await reply.asElement().click();
  const inline = '.git-diff-discussion textarea[placeholder="Write a reply…"]';
  await value(inline, replyText);
  await fill(inline, 'Edited in Changes');
  await value(area, 'Edited in Changes');
  await click(thread + ' [data-discard-reply]');
  await value(area, '');
  await page.waitForSelector(inline, { hidden: true });
  await click('[data-discard-general]');
  await verify('', '');
  check('Timeline and diff share one reply, and explicit cancellation clears both editors', true);

  await fill(area, 'Publish this reply');
  await click(thread + ' button[type=submit]');
  await value(area, '');
  assert.ok(
    server.primary.writes.some(
      (item) => item.path === discussionPath + '/91/notes' && item.payload.body === 'Publish this reply',
    ),
  );
  await fill(area, 'Add this reply to review');
  await click(thread + ' [data-add-to-review]');
  await value(area, '');
  assert.ok(
    server.primary.writes.some(
      (item) =>
        item.path === mrApiPath + '/draft_notes' && item.payload.note === 'Add this reply to review',
    ),
  );
  check('Publishing a reply or adding it to a private review clears the unsent text', true);
}
