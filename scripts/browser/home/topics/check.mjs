import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, respond, state } from './fixture.mjs';
const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const dialog = 'dialog.resource-dialog[open]';
const filter = 'dialog[data-topic-dialog][open]';
const edit = dialog + ' [name=topics]';
const submit = dialog + ' footer [type=submit]';
const prompt = 'dialog.resource-prompt[open]';
const selection = '[data-topic-selection]';
const project = '[data-project-topic=frontend]';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const fill = (selector, text) => page.locator(selector).fill(text);
const press = (key) => page.keyboard.press(key);
const screenshot = async (label, selectors = []) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/topics-' + label + '.webp',
      type: 'webp',
      quality: 92,
    });
  for (const selector of selectors)
    assert.ok(
      await page.$eval(selector, (el) => el.scrollWidth <= el.clientWidth + 1),
      selector,
    );
};
const manage = async () => {
  await page.goto(base + '/repository/77');
  await click(
    'main header button[aria-haspopup=dialog]:not([data-badge-summary] button)',
  );
  await visible(edit);
};
const confirm = async () => {
  await click(submit);
  await visible(prompt);
  await click(prompt + ' footer .gh-btn-primary');
  await gone(prompt);
};
try {
  page.setDefaultTimeout(9000);
  page.on('pageerror', (e) => errors.push(e.stack));
  page.on('dialog', (d) => {
    errors.push(d.type());
    void d.dismiss();
  });
  await page.setViewport({ width: 1250, height: 820 });
  await page.evaluateOnNewDocument((host) => {
    const account = {
      id: 'test',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://' + host,
    };
    if (!localStorage.getItem('githome.language'))
      localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
  }, host);
  await mockProxy(page, '*/git-proxy/' + host + '/*', respond);
  await mockProxy(page, '*://untrusted.example.test/*', (req) => {
    errors.push(req.url());
    return req.respond({ status: 404 });
  });
  await page.goto(base + '/repository/77');
  await visible(project);
  assert.equal((await page.$$('[data-project-topic]')).length, 5);
  await click('[data-topic-expand]');
  await visible('[data-project-topic=release]');
  await screenshot('overview', ['main header', '[data-project-topics]']);
  await click(project);
  await visible('[data-active-topic=frontend]');
  await visible('.home-project-row[title="other/web"]');
  await visible('.home-project-row[title="platform/portal"]');
  assert.equal(new URL(page.url()).searchParams.get('account'), 'test');
  assert.equal(
    new URL(page.url()).searchParams.get('projectTab'),
    'accessible',
  );
  assert.equal(
    await page.$eval('[data-topic-explore]', (el) => el.href),
    'https://' + host + '/explore/projects/topics/frontend',
  );
  await click('[data-topic-filter]');
  await click(filter + ' [name=topics]');
  await visible('[data-suggest-topic=devops]');
  assert.equal(await page.$('[data-suggest-topic=frontend]'), null);
  await click('[data-topic-more]');
  await visible('[data-suggest-topic=typescript]');
  await fill(filter + ' [name=topics]', 'py');
  await visible('[data-suggest-topic=python]');
  await gone('[data-suggest-topic=devops]');
  await press('ArrowDown');
  await press('Enter');
  await visible('[data-remove-topic=python]');
  await screenshot('filter', [filter, filter + ' footer']);
  await click('[data-topic-apply]');
  await gone(filter);
  await visible('[data-active-topic=python]');
  await gone('.home-project-row[title="platform/portal"]');
  await visible('.home-project-row[title="other/web"]');
  await fill('.home-project-search input', 'Web');
  await page.waitForFunction(
    () => new URL(location.href).searchParams.get('projectQ') === 'Web',
  );
  await visible('.home-project-row[title="other/web"]');
  assert.ok(
    state.searches.some(
      (p) => p.topic === 'frontend,python' && p.search === 'Web',
    ),
  );
  await screenshot('results', ['.home-projects', selection]);
  await click('[data-active-topic=python]');
  await gone('[data-active-topic=python]');
  await click('[data-active-topic=frontend]');
  await gone(selection);
  assert.equal(new URL(page.url()).searchParams.get('projectTopic'), null);
  assert.equal(new URL(page.url()).searchParams.get('projectQ'), 'Web');
  console.log(
    '✓ Overview, account-scoped projects with all topics, paged suggestions and independent text search',
  );
  await manage();
  await fill(dialog + ' .resource-nav input[type=search]', 'topics');
  await visible('[data-setting-result=topics]');
  await press('Enter');
  await visible(edit + ':focus');
  await visible('[data-suggest-topic=devops]');
  await press('Escape');
  await gone('[data-topic-suggestions]');
  await visible(dialog);
  await click('[data-remove-topic=product]');
  await fill(edit, 'py');
  await visible('[data-suggest-topic=python]');
  await click('[data-suggest-topic=python]');
  await visible('[data-unsaved-settings]');
  await page.focus(edit);
  await page.keyboard.sendCharacter('python, git, Git');
  await visible('[data-remove-topic=git]');
  assert.equal((await page.$$('[data-remove-topic=python]')).length, 1);
  await click(dialog + ' [data-section=actions]');
  await click(dialog + ' [data-section=edit]');
  await visible('[data-remove-topic=git]');
  await screenshot('editor', [dialog, dialog + ' .resource-body']);
  const expected = [...state.project.topics.slice(1), 'python', 'git'];
  await confirm();
  await visible(dialog + ' .resource-body [role=status]');
  assert.deepEqual(state.writes, [
    ['PUT', '/projects/77', { topics: expected }],
  ]);
  await click(dialog + ' footer button');
  await visible('[data-project-topic=frontend]');
  await gone('[data-project-topic=product]');
  console.log(
    '✓ Settings search, keyboard and pointer selection, paste, duplicates, drafts, exact PUT and refreshed overview',
  );
  await manage();
  state.missing = true;
  await fill(edit, 'on-server');
  await visible('[data-topic-suggestions] [role=status]');
  await visible('[data-topic-more]');
  await press('Enter');
  await visible('[data-remove-topic=on-server]');
  state.missing = false;
  state.ignore = true;
  await confirm();
  await visible('[data-settings-unconfirmed]');
  assert.match(
    await page.$eval('[data-settings-unconfirmed]', (el) => el.textContent),
    /topics/i,
  );
  state.ignore = false;
  await manage();
  await click('[data-remove-topic=frontend]');
  const before = state.writes.length;
  state.project.topics.push('another-user');
  await confirm();
  await visible(dialog + ' [role=alert]');
  assert.equal(state.writes.length, before);
  console.log(
    '✓ Manual input on missing suggestions, server ignoring topics and concurrent changes',
  );
  await click(dialog + ' footer button');
  await click(prompt + ' .gh-btn-danger');
  await gone(dialog);
  await page.goto(
    base + '/?explorer=projects&projectTab=accessible&account=test',
  );
  await click('.home-projects .home-panel-header .gh-btn-primary');
  await click('.resource-create-menu button:first-child');
  await fill(dialog + ' [name=name]', 'Docs');
  await fill(edit, 'frontend');
  await click(submit);
  await page.waitForFunction(() =>
    location.pathname.endsWith('/repository/99'),
  );
  assert.deepEqual(state.writes.at(-1).slice(0, 2), ['POST', '/projects']);
  assert.deepEqual(state.writes.at(-1)[2].topics, ['frontend']);
  console.log('✓ New project includes manually entered topics');
  for (const lang of ['en', 'ru', 'fr', 'zh-CN']) {
    await page.setViewport({ width: 320, height: 650, hasTouch: true });
    await page.emulateMediaFeatures([
      {
        name: 'prefers-color-scheme',
        value: ['ru', 'fr'].includes(lang) ? 'dark' : 'light',
      },
    ]);
    await page.evaluate(
      (lang) => localStorage.setItem('githome.language', lang),
      lang,
    );
    await manage();
    await click(edit);
    await visible('[data-suggest-topic=devops]');
    await screenshot('mobile-edit-' + lang, [
      dialog,
      dialog + ' .resource-body',
      '[data-topic-input]',
    ]);
    await press('Escape');
    await press('Escape');
    await gone(dialog);
    await click(project);
    await visible(selection);
    await screenshot('mobile-results-' + lang, ['.home-projects', selection]);
    await click('[data-topic-filter]');
    await click(filter + ' [name=topics]');
    await visible('[data-suggest-topic=devops]');
    await screenshot('mobile-filter-' + lang, [filter, filter + ' footer']);
    await press('Escape');
    await press('Escape');
    await gone(filter);
  }
  assert.deepEqual(errors, []);
  console.log(
    '✓ 320px, light and dark themes, long topic names and four languages',
  );
} catch (error) {
  console.error(
    page.url(),
    state.writes,
    state.topics.slice(-3),
    state.searches.slice(-3),
    errors,
    await page.evaluate(() =>
      [...document.querySelectorAll('dialog[open]')].map((el) =>
        el.innerText.slice(-550),
      ),
    ),
  );
  await screenshot('failed').catch(() => {});
  throw error;
} finally {
  await browser.close();
}
