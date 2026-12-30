import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { body, host, projectId, iid, mrApiPath, discussionPath } from '../fixture.mjs';
import { createOutcomeFixture } from './fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE ?? 'en';
const strings = JSON.parse(await readFile(
  new URL('../../../../src/shared/lib/i18n/locales/' + lang + '.json', import.meta.url), 'utf8'));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const notes = mrApiPath + '/draft_notes';
const dialog = 'dialog.draft-review[open]';
const prompt = 'dialog.draft-confirm[open]';
const item = id => '.mr-overview-content [data-mr-discussion-id="' + id + '"]';
const form = item(91) + ' .mr-discussion-reply-form';
const textarea = form + ' textarea';
const inline = '.git-diff-discussion';
const options = ' [data-draft-options]';
const action = '[data-draft-resolve]';
const select = dialog + ' [data-draft-outcome]';
const publish = dialog + ' [data-draft-publish-all]';
const click = selector => page.locator(selector).click();
const visible = selector => page.waitForSelector(selector, { visible:true });
const gone = selector => page.waitForSelector(selector, {hidden:true});
const screen = async name => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({path:process.env.GITHOME_SCREENSHOTS + '/reply-' + name + '-' + lang + '.webp'});
};
const reply = 'Covered the logout path.';
const server = createOutcomeFixture();
server.mode = 'reply';
server.drafts.length = 0;
const errors = [];
let id = 0;
let closed = false;
let allowResolution = true;
const send = (request, data, status = 200) => request.respond({
  status, contentType:'application/json', body:data == null ? '' : JSON.stringify(data),
});
const open = async () => {
  await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid);
  await click('.mr-overview-segments button::-p-text(' + strings['workbench.discussion'] + ')');
  await visible(textarea);
};
const sendDraft = async () => {
  await click(publish);
  await visible(prompt + ' [data-draft-preview]');
  assert.ok((await page.$eval(prompt, node => node.innerText)).includes(strings['draftReview.resolves']));
  await click(prompt + ' footer button:last-child');
};

try {
  page.setDefaultTimeout(15000);
  await page.setViewport({width:1280,height:840});
  page.on('pageerror', e => errors.push(e.stack));
  await page.evaluateOnNewDocument((host, lang) => {
    if (location.origin === 'null') return;
    const account = {id:'replies',provider:'gitlab',gitlabUrl:'https://' + host,gitToken:'fixture'};
    localStorage.setItem('githome.language',lang);
    localStorage.setItem('githome:connections',JSON.stringify({activeId:account.id,items:[account]}));
  }, host, lang);
  await mockProxy(page,'*/git-proxy/' + host + '/*', request => {
    const path = new URL(request.url()).pathname.replace('/git-proxy/' + host, '');
    const method = request.method();
    if (method === 'GET' && path === discussionPath)
      return server.handle({...request,respond: res => {
        const threads = JSON.parse(res.body);
        const byId = id => threads.find(thread => thread.id === String(id)).notes[0];
        byId(91).resolved = closed;
        byId(92).can_toggle_resolution = false;
        byId(95).internal = true;
        byId(98).confidential = true;
        return send(request,threads);
      }});
    if (method === 'POST' && path === notes) {
      const payload = JSON.parse(request.postData());
      server.writes.push(['draft',payload]);
      const note = {id: ++id,author_id:21,merge_request_id:101,note:payload.note,
        discussion_id:payload.in_reply_to_discussion_id,resolve_discussion:payload.resolve_discussion};
      server.drafts.push(note);
      return send(request,note,201);
    }
    if (method === 'PUT' && path.endsWith('/publish') && server.drafts[0]?.resolve_discussion)
      closed = allowResolution;
    return server.handle(request);
  });

  await open();
  await visible(form + options);
  assert.equal(await page.$(item(92) + options), null);
  await visible(item(95) + ' [data-internal-note]');
  await visible(item(98) + ' [data-internal-note]');
  await visible(item(98) + ' form [data-internal-note]');
  await click(item(95) + ' [data-start-thread]');
  await visible(item(95) + ' form [data-internal-note]');
  assert.equal(await page.$(item(95) + options), null);
  await page.locator(textarea).fill(reply);
  await click(form + options);
  await visible(action);
  await screen('options');
  await page.keyboard.press('Escape');
  await gone(action);
  assert.deepEqual(server.writes, []);
  await click(form + options);
  await click(action);
  await visible(form + ' [data-view-draft]');
  assert.equal(await page.$(form + ' [data-add-to-review]'), null);
  assert.equal(await page.$eval(textarea, node => node.value), '');
  assert.deepEqual(server.writes, [['draft', { note: reply, in_reply_to_discussion_id: '91', resolve_discussion: true }]]);
  assert.equal(closed, false);
  await click(form + ' [data-view-draft]');
  await visible(publish + ':enabled');
  await screen('review');
  await sendDraft();
  await visible(dialog + ' footer [role=status]');
  assert.equal(closed, true);
  assert.deepEqual(server.writes[1], ['single',1]);
  await click('[data-draft-close]');
  await gone(dialog);
  console.log('✓ Internal notes, inherited visibility, duplicate prevention, delayed resolution and confirmation');

  allowResolution = false;
  closed = false;
  await page.setViewport({width:320, height:680});
  await page.reload();
  const replyButton = await page.waitForFunction((text,label) => {
    const row = [...document.querySelectorAll('.git-diff-discussion')].find(el => el.innerText.includes(text));
    return row && [...row.querySelectorAll('button')].find(el => el.innerText === label);
  },{},body.current,strings['diff.reply']);
  await replyButton.asElement().evaluate(node => node.click());
  await page.locator(inline + ' textarea').fill(reply);
  await click(inline + options);
  await visible(action);
  assert.ok(await page.$eval(action, node => {
    const box = node.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight;
  }));
  await screen('mobile');
  await click(action);
  await visible('[data-draft-review]');
  assert.deepEqual(server.writes[2], server.writes[0]);
  await click('[data-draft-review]');
  await visible(select + ':enabled');
  await page.select(select, 'approve');
  await sendDraft();
  await visible(dialog + ' footer [role=alert]');
  assert.deepEqual(server.writes.slice(3), [['single',2]]);
  const message = await page.$eval(dialog + ' footer [role=alert]', node => node.innerText);
  assert.ok(message.includes(strings['draftReview.resolutionFailed']));
  assert.ok(message.includes(strings['draftReview.withheld']));
  assert.equal(await page.$(publish), null);
  await screen('failed-resolution');
  assert.deepEqual(server.errors, []);
  assert.deepEqual(errors, []);
  console.log('✓ The inline action fits at 320px and cannot approve if GitLab left the thread open');
} catch (error) {
  console.error(server.writes,server.errors,errors,await page.evaluate(() => document.body.innerText.slice(0,1450)).catch(() => {}));
  await screen('failed').catch(() => {});
  throw error;
} finally {
  await browser.close();
}
