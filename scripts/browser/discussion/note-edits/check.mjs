import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { createFixture, discussionPath, filePath, host, iid, projectId } from '../fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const locale = process.env.TEST_LANGUAGE || 'en';
const words = JSON.parse(
  readFileSync(new URL('../../../../src/shared/lib/i18n/locales/' + locale + '.json', import.meta.url)),
);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const fixture = createFixture({ secondFile: true });
const pending = Promise.withResolvers();
const writes = [];
const errors = [];
const editor = '.git-diff-discussion article textarea';
const edit = '.git-diff-discussion button[aria-label="' + words['review.editComment'] + '"]';
const save = '.git-diff-discussion article button::-p-text(' + words['common.save'] + ')';
const next = '[data-pager=bottom] [data-page-step=next]';
const prev = '[data-pager=top] [data-page-step=previous]';
const first = '.git-diff > article[data-nav-path="' + filePath + '"]';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const hidden = (selector) => page.waitForSelector(selector, { hidden: true });
const turn = async () => {
  await click(next);
  await hidden(first);
  await click(prev);
  await visible(first);
};
const screenshot = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/mr-note-edit-' + name + '.webp' });
};
let saved;
try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.setViewport({ width: 1320, height: 870 });
  await page.evaluateOnNewDocument(
    (host, locale) => {
      const account = {
        id: 'notes',
        provider: 'gitlab',
        gitlabUrl: 'https://' + host,
        gitToken: 'fixture',
      };
      localStorage.setItem('githome.language', locale);
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({ activeId: account.id, items: [account] }),
      );
    },
    host,
    locale,
  );
  await mockProxy(page, '*/git-proxy/*', async (request) => {
    const path = new URL(request.url()).pathname.replace('/git-proxy/' + host, '');
    if (path.startsWith(discussionPath + '/') && request.method() === 'PUT') {
      const { body } = JSON.parse(request.postData());
      writes.push([path, body]);
      if (writes.length === 1)
        return request.respond({
          status: 422,
          contentType: 'application/json',
          body: '{"message":"Rejected"}',
        });
      await pending.promise;
      saved = { id: Number(path.split('/').at(-1)), body };
      return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(saved) });
    }
    return fixture.handle({
      ...request,
      respond: (response) => {
        if (path !== discussionPath || !saved) return request.respond(response);
        const data = JSON.parse(response.body);
        for (const discussion of data)
          for (const note of discussion.notes) if (note.id === saved.id) note.body = saved.body;
        return request.respond({ ...response, body: JSON.stringify(data) });
      },
    });
  });
  await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid, {
    waitUntil: 'domcontentloaded',
  });
  await click('div:has(+ .git-diff) .git-diff-single-toggle');
  await visible(prev + ':disabled');
  await click(edit);
  const draft = 'Keep my local edit';
  await page.locator(editor).fill(draft);
  await turn();
  await visible(editor);
  assert.equal(await page.$eval(editor, (el) => el.value), draft);
  await click(save);
  await page.waitForFunction(
    () =>
      document.querySelector('.git-diff-discussion article textarea:not(:disabled)') &&
      document.querySelector('.git-diff-discussion article')?.textContent.includes('422'),
  );
  await turn();
  await visible(editor);
  assert.equal(await page.$eval(editor, (el) => el.value), draft);
  await screenshot('retry');
  const finalText = 'Saved after visiting another file';
  await page.locator(editor).fill(finalText);
  await click(save);
  await visible(editor + ':disabled');
  await turn();
  await visible(editor + ':disabled');
  pending.resolve();
  await hidden(editor);
  await visible('.git-diff-discussion article p::-p-text(' + finalText + ')');
  await turn();
  await visible('.git-diff-discussion article p::-p-text(' + finalText + ')');
  assert.equal(await page.$(editor), null);
  assert.equal(writes.length, 2);
  assert.match(writes[0][0], /\/discussions\/\d+\/notes\/\d+$/);
  assert.deepEqual(writes, [
    [writes[0][0], draft],
    [writes[0][0], finalText],
  ]);
  assert.deepEqual(errors, []);
  await screenshot('saved');
  console.log('GitLab inline edits survive remount, retain on failure and close on success', locale);
} catch (error) {
  console.error(writes, errors, await page.evaluate(() => document.body.innerText.slice(0, 1900)));
  await screenshot('error');
  throw error;
} finally {
  pending.resolve();
  await browser.close();
}
