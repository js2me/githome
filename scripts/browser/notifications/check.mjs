import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { desktopMock, mockGitLab } from './gitlab.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
page.setDefaultTimeout(8500);
const errors = [];
page.on('pageerror', error => errors.push(error));
const section = 'section[aria-label="Notifications"]';
const settings = 'dialog[open] section[aria-labelledby="settings-notifications"]';
const globalToggle = settings + ' input[type=checkbox]';
const local = () => page.evaluate(() => JSON.parse(localStorage.getItem('githome:notifications')));
const screenshot = async name => {
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/${name}.png` });
};
const clickText = async (root, text) => {
  const handle = await page.waitForFunction(
    (root, text) => {
      for (const element of document.querySelectorAll(root)) {
        const controls = element.matches('button,label')
          ? [element]
          : element.querySelectorAll('button,label');
        for (const item of controls) {
          if (item.getClientRects().length && item.textContent.trim() === text && !item.disabled) return item;
        }
      }
    },
    {},
    root,
    text,
  );
  await handle.asElement().click();
  await handle.dispose();
};
const openSettings = async () => {
  await page.click('button[aria-label="Settings"][aria-haspopup="dialog"]');
  await page.waitForSelector('dialog[open] nav');
  await clickText('dialog[open] nav', 'Notifications');
  await page.waitForSelector(globalToggle);
};
const closeSettings = () => page.click('dialog[open] [aria-label="Close settings"]');
const noOverflow = async selector => {
  assert.ok(
    await page.$eval(
      selector,
      el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1,
    ),
    selector,
  );
};
const open = target => page.evaluate(value => window.testNotifications.open(value), target);
const tick = () => page.evaluate(() => window.testNotifications.tick());
const listeners = () => page.evaluate(() => window.testNotifications.listeners());
const monitorReads = history =>
  history.filter(
    ({ path, search }) =>
      /\/(pipelines|merge_requests)$/.test(path) &&
      search.includes('order_by=updated_at') &&
      search.includes('per_page=100'),
  );

try {
  await page.setViewport({ width: 1380, height: 880 });
  await page.evaluateOnNewDocument(desktopMock);
  const gitlab = await mockGitLab(page);
  const url = base + '/repository/77/settings?account=two';
  await page.goto(url);
  await page.waitForFunction(() => document.body.innerText.includes('Editing requires Maintainer'));
  await clickText('nav[aria-label="Settings sections"]', 'Notifications');
  await page.waitForSelector(section + ' select');
  await screenshot('repository-empty');
  await page.select(section + ' select', 'reviewer');
  await clickText(section + ' fieldset', 'Opened');
  await clickText(section + ' fieldset', 'New comment');
  await clickText(section + ' header button', 'Pipeline');
  await page.select(section + ' form select', 'branch');
  await page.type(section + ' form input[list]', 'main');
  await clickText(section + ' form', 'Failure');
  await clickText(section + ' form', 'Save');
  await clickText(section + ' header button', 'Job');
  await page.type(section + ' form input[list]', 'deploy');
  await clickText(section + ' form', 'Save');
  const saved = await local();
  assert.equal(saved.enabled, false);
  const project = saved.projects[0];
  assert.equal(project.connectionId, 'two');
  assert.equal(project.scope, 'reviewer');
  assert.deepEqual(project.events, ['opened', 'comment']);
  assert.equal(project.rules[0].ref, 'main');
  assert.deepEqual(project.rules[0].events, ['failed']);
  assert.equal(project.rules[1].job, 'deploy');
  assert.ok(!JSON.stringify(saved).includes('token-'));
  assert.equal(await listeners(), 0);
  await tick();
  assert.equal(monitorReads(gitlab.history).length, 0);
  assert.ok(
    !gitlab.history.some(({ path }) => path.endsWith('/jobs') || path.endsWith('/repository/branches')),
  );
  await page.reload();
  await page.waitForSelector(section + ' [aria-label^="Edit rule"]');
  assert.equal(await listeners(), 0);
  assert.equal(monitorReads(gitlab.history).length, 0);
  await openSettings();
  assert.equal(await page.$eval(globalToggle, el => el.checked), false);
  await screenshot('settings-disabled');
  await page.click(globalToggle);
  await page.waitForFunction(() => window.testNotifications.listeners() === 1);
  await clickText(settings, 'Send test');
  await page.waitForFunction(() => window.testNotifications.messages.length === 1);
  assert.equal(await page.evaluate(() => window.testNotifications.messages[0].target), undefined);
  await screenshot('settings');
  await clickText(settings, 'tools/app');
  await page.waitForSelector('dialog[open]', { hidden: true });
  await page.waitForSelector(section + ' select');
  assert.equal(new URL(page.url()).searchParams.get('account'), 'two');
  assert.equal(new URL(page.url()).searchParams.get('section'), 'notifications');
  await clickText(section + ' header button', 'Job');
  const form = section + ' form';
  await page.select(form + ' select', 'tag');
  await page.focus(form + ' input[list$="-refs"]');
  await page.waitForSelector(form + ' datalist option[value="v1"]');
  await page.select(form + ' select', 'branch');
  await page.focus(form + ' input[list$="-refs"]');
  await page.waitForSelector(form + ' datalist option[value="release/next"]');
  await page.focus(form + ' input[list$="-jobs"]');
  await page.waitForSelector(form + ' datalist option[value="deploy"]');
  assert.equal((await page.$$(form + ' datalist option')).length, 2);
  await screenshot('editor');
  await page.setViewport({ width: 390, height: 840 });
  await page.waitForSelector(form);
  await page.$eval(form, el => el.scrollIntoView({ block: 'end' }));
  await noOverflow(section);
  await noOverflow(form);
  await screenshot('editor-mobile');
  await clickText(form, 'Cancel');
  await page.$eval(section, el => el.scrollIntoView({ block: 'start' }));
  await screenshot('repository-mobile');
  await page.setViewport({ width: 1380, height: 880 });
  await page.waitForSelector(section);
  assert.equal(await listeners(), 1);
  assert.equal(monitorReads(gitlab.history).length, 2);
  assert.ok(monitorReads(gitlab.history).every(item => item.token === 'token-two'));

  gitlab.changed = true;
  await tick();
  await page.waitForFunction(() => window.testNotifications.messages.filter(msg => msg.target).length === 3);
  const events = await page.evaluate(() => window.testNotifications.messages.filter(msg => msg.target));
  assert.ok(events.every(msg => msg.target.connectionId === 'two'));
  const ci = events.filter(msg => msg.target.pipelineId === 101);
  assert.equal(ci.length, 2);
  assert.ok(ci.every(msg => msg.body === 'Publish changes\ntools/app #101'));
  assert.match(ci.find(msg => msg.target.jobId).title, /deploy · app · main/);
  assert.equal(gitlab.history.filter(req => req.path.includes('/repository/commits/')).length, 1);
  await tick();
  await screenshot('repository');
  assert.equal(
    await page.evaluate(() => window.testNotifications.messages.filter(msg => msg.target).length),
    3,
  );
  await page.goto(base + '/repository/77/settings?account=one');
  await page.waitForFunction(() => window.testNotifications.listeners() === 1);
  await openSettings();
  await open(events.find(msg => msg.target.jobId).target);
  await page.waitForSelector('.pipeline-job-dialog[open] h2');
  assert.equal(await page.$eval('.pipeline-job-dialog[open] h2', el => el.textContent), 'deploy');
  assert.equal(new URL(page.url()).searchParams.get('account'), 'two');
  assert.equal(new URL(page.url()).searchParams.get('pipeline'), '101');
  assert.equal(new URL(page.url()).searchParams.get('job'), '301');
  await page.waitForFunction(() =>
    document.querySelector('.pipeline-job-dialog')?.innerText.includes('test output'),
  );
  assert.equal(gitlab.history.find(req => req.path.endsWith('/jobs/301/trace'))?.token, 'token-two');
  await screenshot('job');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !new URL(location.href).searchParams.has('job'));
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { hidden: true });
  await page.waitForFunction(() => !new URL(location.href).searchParams.has('pipeline'));
  await open(events.find(msg => msg.target.pipelineId && !msg.target.jobId).target);
  await page.waitForSelector('dialog[open] h2');
  assert.match(await page.$eval('dialog[open] h2', el => el.textContent), /#101/);
  await open(events.find(msg => msg.target.iid).target);
  await page.waitForFunction(() => location.pathname.endsWith('/merge-requests/12'));
  assert.equal(new URL(page.url()).searchParams.get('account'), 'two');
  await page.goto(url + '&section=notifications');
  await page.waitForSelector(section + ' select');
  await openSettings();
  await page.click(globalToggle);
  await page.waitForFunction(() => window.testNotifications.listeners() === 0);
  assert.equal((await local()).enabled, false);
  const count = monitorReads(gitlab.history).length;
  await tick();
  await closeSettings();
  await page.reload();
  await page.waitForSelector(section + ' select');
  assert.equal(monitorReads(gitlab.history).length, count);
  assert.equal((await local()).projects[0].rules.length, 2);
  await page.click(section + ' [aria-label^="Edit rule"]');
  await clickText(form, 'Success');
  await clickText(form, 'Save');
  const edited = (await local()).projects[0].rules;
  assert.equal(edited[0].id, project.rules[0].id);
  assert.deepEqual(edited[0].events, ['failed', 'success']);
  assert.deepEqual(edited[1], project.rules[1]);
  await page.click(section + ' [aria-label^="Delete rule"]');
  assert.deepEqual((await local()).projects[0].rules, [project.rules[1]]);
  await page.click(section + ' [aria-label^="Delete rule"]');
  await clickText(section + ' fieldset', 'Opened');
  await clickText(section + ' fieldset', 'New comment');
  assert.equal((await local()).projects.length, 0);
  assert.equal(monitorReads(gitlab.history).length, count);

  await clickText(section + ' header button', 'Pipeline');
  await page.select(form + ' select', 'allTags');
  assert.equal(await page.$(form + ' input:not([type="checkbox"])'), null);
  await clickText(form, 'Any status change');
  await clickText(form, 'New run');
  await clickText(form, 'Save');
  await clickText(section + ' header button', 'Job');
  await page.select(form + ' select', 'tagPattern');
  const pattern = form + ' input[placeholder="release-*"]';
  await page.type(form + ' input[list$="-jobs"]', 'deploy');
  assert.ok(await page.$eval(form + ' [type="submit"]', el => el.disabled));
  await page.type(pattern, 'v*-prod');
  await screenshot('tag-pattern');
  await clickText(form, 'Save');
  await page.reload();
  await page.waitForSelector(section + ' [aria-label^="Edit rule"]');
  const tagRules = (await local()).projects[0].rules;
  assert.deepEqual(tagRules.map(({ source, ref, job, events }) => [source, ref, job, events]), [
    ['allTags', '', '', ['started']],
    ['tagPattern', 'v*-prod', 'deploy', ['finished']],
  ]);
  await page.click(section + ' [aria-label^="Edit rule"][aria-label*="v*-prod"]');
  assert.equal(await page.$eval(pattern, el => el.value), 'v*-prod');
  await page.select(form + ' select', 'tag');
  await page.type(form + ' input[list$="-refs"]', 'v1');
  await clickText(form, 'Save');
  const updatedTags = (await local()).projects[0].rules;
  assert.deepEqual(updatedTags[0], tagRules[0]);
  assert.deepEqual(updatedTags[1], { ...tagRules[1], source: 'tag', ref: 'v1' });

  await page.setViewport({ width: 340, height: 780, isMobile: true, hasTouch: true });
  for (const lang of ['ru', 'fr', 'zh-CN']) {
    const labels = JSON.parse(
      await readFile(new URL(`../../../src/shared/lib/i18n/locales/${lang}.json`, import.meta.url), 'utf8'),
    );
    await page.evaluate(value => sessionStorage.setItem('test.locale', value), lang);
    await page.goto(url + '&section=notifications');
    const panel = `section[aria-label="${labels['notifications.title']}"]`;
    await page.waitForSelector(panel + ' select');
    await noOverflow(panel);
    await clickText(panel + ' header button', labels['notifications.jobRule']);
    await page.select(panel + ' form select', 'branch');
    await noOverflow(panel + ' form');
    await screenshot('editor-' + lang);
    await page.select(panel + ' form select', 'tagPattern');
    assert.equal(
      await page.$eval(panel + ' form input[aria-describedby]', el =>
        document.getElementById(el.getAttribute('aria-describedby')).textContent),
      labels['notifications.tagPatternHelp'],
    );
    await page.$eval(panel + ' form', el => el.scrollIntoView({ block: 'center' }));
    await noOverflow(panel + ' form');
    await screenshot('tag-pattern-' + lang);
    await page.click(`button[aria-label="${labels['settings.title']}"][aria-haspopup="dialog"]`);
    await clickText('dialog[open] nav', labels['notifications.title']);
    await page.waitForSelector(globalToggle);
    await noOverflow(settings);
    await noOverflow('dialog[open] nav');
    await screenshot('settings-' + lang);
    assert.ok(!(await page.$eval(settings, el => el.innerText.includes('notifications.'))));
  }
  assert.deepEqual(errors, []);
  console.log('Notification settings, subscriptions, permissions, filters and navigation passed');
} catch (error) {
  console.error(
    'At',
    page.url(),
    errors.map(e => e.message),
  );
  console.error(await page.evaluate(() => document.body.innerText.slice(-1300)).catch(() => null));
  await screenshot('failed');
  throw error;
} finally {
  await browser.close();
}
