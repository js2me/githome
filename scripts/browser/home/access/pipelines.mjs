import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [], writes = [];
const site = 'pipeline-settings.example.test';
const project = {
  id: 77,
  name: 'Portal',
  path: 'portal',
  path_with_namespace: 'platform/portal',
  web_url: 'https://' + site + '/platform/portal',
  visibility: 'private',
  description: 'Product team',
  default_branch: 'main',
  merge_method: 'merge',
  squash_option: 'default_off',
  only_allow_merge_if_pipeline_succeeds: false,
  allow_merge_on_skipped_pipeline: null,
  automatic_rebase_enabled: false,
  merge_pipelines_enabled: false,
  merge_trains_enabled: false,
  merge_trains_skip_train_allowed: false,
  merge_train_enforcement: 'allow_bypass',
  max_pipelines_per_merge_train: null,
  ci_config_path: null,
  ci_allow_fork_pipelines_to_run_in_parent_project: false,
  protect_merge_request_pipelines: false,
  ci_skip_branch_pipelines_for_mrs: false,
};
let permission = true;
let ignoreSetting = false;
const dialog = 'dialog.resource-dialog[open]';
const prompt = 'dialog.resource-prompt[open]';
const ok = prompt + ' footer button:last-child';
const save = dialog + ' [type=submit]';
const key = (name) => dialog + ' [name=' + name + ']';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const toggle = (name) => click(key(name));
const disabled = (name) => page.$eval(key(name), (el) => el.matches(':disabled'));
const select = (name,value) => page.select(key(name),value);
const checked = (name) => page.$eval(key(name), (el) => el.checked);
const show = async (section) => {
  if (await page.$eval('.resource-nav-trigger', (node) => !!node.getClientRects().length))
    await click('.resource-nav-trigger');
  await click(dialog + ' [data-section=' + section + ']');
};
const open = async () => {
  await click('main header button[aria-haspopup=dialog]');
  await visible(key('name'));
};
const close = async () => {
  await click(dialog + ' footer button');
  await gone(dialog);
};
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/pipelines-' + name + '.webp',
      type: 'webp',
      quality: 90,
    });
};
const fits = async (selector) =>
  assert.ok(await page.$eval(selector, (el) => el.scrollWidth <= el.clientWidth), selector);
try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1260, height: 810 });
  await page.evaluateOnNewDocument((site) => {
    const account = {
      id: 'test', provider: 'gitlab', gitToken: 'fixture', gitlabUrl: 'https://' + site,
    };
    if (!localStorage.getItem('githome.language')) localStorage.setItem('githome.language','ru');
    localStorage.setItem('githome:connections', JSON.stringify({ items: [account], activeId: account.id }));
  }, site);
  await mockProxy(page, '*/git-proxy/' + site + '/*', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4')[1];
    let data = [];
    if (url.pathname.endsWith('/api/graphql'))
      data = {
        data: {
          subject: {
            id: 'gid://gitlab/Project/77',
            markedForDeletion: false,
            isSelfDeletionScheduled: false,
            userPermissions: {edit: permission, rename: true, visibility:true},
          },
        },
      };
    if (path === '/user') data = { id: 42, name: 'Tester', username: 'tester' };
    if (path === '/projects') data = [project];
    if (path === '/markdown') data = { html: '<p>Documentation</p>' };
    if (path && path !== '/markdown' && request.method() !== 'GET') {
      const body = JSON.parse(request.postData() || '{}');
      writes.push({ path, method: request.method(), body });
      if (path === '/projects/77' && request.method() === 'PUT' && !ignoreSetting)
        Object.assign(project, body);
    }
    if (path === '/projects/77') data = project;
    return request.respond({status: 200, contentType:'application/json', body: JSON.stringify(data)});
  });
  await page.goto(base + '/repository/77');
  await open();
  await show('merge');
  const auto = 'automatic_rebase_enabled';
  const skipped = 'allow_merge_on_skipped_pipeline';
  const results = 'merge_pipelines_enabled';
  const trains = 'merge_trains_enabled';
  const limit = 'max_pipelines_per_merge_train';
  const enforcement = 'merge_train_enforcement';
  const bypass = 'merge_trains_skip_train_allowed';
  const fork = 'ci_allow_fork_pipelines_to_run_in_parent_project';
  const protectedCI = 'protect_merge_request_pipelines';
  const branch = 'ci_skip_branch_pipelines_for_mrs';
  for (const name of [auto, skipped, trains]) assert.equal(await disabled(name), true, name);
  await gone(key(limit));
  await screen('initial');
  await select('merge_method', 'ff');
  assert.equal(await disabled(auto), false);
  await toggle('only_allow_merge_if_pipeline_succeeds');
  await toggle(skipped);
  await toggle(results);
  await toggle(trains);
  await visible(key(limit));
  assert.equal(await disabled(bypass), true);
  await select('merge_method', 'merge');
  assert.equal(await disabled(auto), true);
  assert.equal(await disabled(bypass), false);
  await select(enforcement,'enforce_for_all_users');
  assert.equal(await disabled(bypass), true);
  await select(enforcement,'enforce_with_owner_override');
  assert.equal(await disabled(bypass), false);
  await toggle(bypass);
  await page.locator(key(limit)).fill('0');
  await show('automation');
  await click(save);
  await visible(key(limit));
  assert.ok(await page.$(key(limit) + ':invalid'));
  await page.locator(key(limit)).fill('3');
  await screen('trains');
  await show('automation');
  for (const name of [fork,protectedCI,branch]) await toggle(name);
  await screen('ci');
  await click(save);
  await visible(prompt);
  await screen('confirm');
  assert.equal(await page.$$eval(prompt+' .resource-policy-row', (els) => els.length),10);
  assert.ok(await page.$$eval(prompt+' aside p', (els) => els.length >= 2));
  await page.keyboard.press('Escape');
  await gone(prompt);
  assert.ok(await checked(fork));
  assert.deepEqual(writes,[]);
  for (const reason of ['method','rights']) {
    await click(save);
    await visible(prompt);
    if (reason === 'method') project.merge_method = 'ff';
    else permission = false;
    await click(ok);
    await visible(dialog + ' footer [role=alert]');
    assert.deepEqual(writes,[]);
    project.merge_method = 'merge';
    permission = true;
  }
  await click(save);
  await click(ok);
  await visible(dialog + ' [role=status]');
  assert.deepEqual(writes,[{
    path:'/projects/77',method:'PUT',
    body:{
      only_allow_merge_if_pipeline_succeeds:true,
      [skipped]:true,[results]:true,[trains]:true,[bypass]:true,
      [enforcement]:'enforce_with_owner_override',[limit]:3,
      [fork]:true,[protectedCI]:true,[branch]:true,
    },
  }]);
  await close();

  // A 200 response with a server-side feature gate must not claim success.
  await open();
  await show('merge');
  await toggle(bypass);
  ignoreSetting = true;
  await click(save);
  await click(ok);
  await visible(dialog + ' .resource-body [role=alert]');
  assert.equal(writes.length,2);
  assert.deepEqual(writes[1].body,{[bypass]:false});
  await close();
  ignoreSetting = false;

  await page.setViewport({width:320,height:658,hasTouch:true});
  for (const language of ['ru','fr','zh-CN','en']) {
    await page.evaluate((language) => localStorage.setItem('githome.language',language),language);
    await page.reload();
    await open();
    await show('merge');
    await visible(key(limit));
    assert.equal(await page.$eval(key(limit),(el) => el.value),'3');
    await page.$eval(key(limit),(el) => el.scrollIntoView({block:'center'}));
    await fits(dialog);
    await fits('.resource-body');
    await screen('mobile-trains-'+language);
    await show('automation');
    await visible(key(protectedCI));
    await fits('.resource-body');
    await screen('mobile-ci-'+language);
    await close();
  }
  project.merge_method='future';
  project.squash_option='future';
  delete project[enforcement];
  delete project[limit];
  project[trains]=false;
  project[bypass]=false;
  await open();
  await show('merge');
  for(const name of ['merge_method','squash_option',trains,bypass])
    assert.equal(await page.$(key(name)),null,name);
  await close();
  assert.equal(writes.length,2);
  assert.deepEqual(errors,[]);
  console.log('MR pipeline and train dependencies, CI risks, permissions, concurrent updates and 320px in four languages passed');
} catch (error) {
  console.error(page.url(),errors,writes,await page.evaluate(() =>
    [...document.querySelectorAll('dialog[open]')].map((el)=>el.innerText.slice(-1200))));
  await screen('failed');
  throw error;
} finally {
  await browser.close();
}
