import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, project, respond, setup, state } from './fixture.mjs';
const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const trigger = '[data-project-clone]';
const menu = '[data-project-addresses]';
const address = menu + ' [data-clone-address]';
const command = menu + ' [data-clone-command]';
const ssh = menu + ' [data-clone-protocol=SSH]';
const native = menu + ' [data-native-clone]';
const local = 'section[aria-label="Local copies"]';
const localButton = local + ' header button:first-child';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const text = (selector) => page.$eval(selector, (el) => el.textContent);
const theme = (value) =>
  page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value }]);
const shot = async (label) => {
  assert.ok(
    await page.$eval(menu, (node) => {
      const panel = node.closest('[role=dialog]');
      const box = panel.getBoundingClientRect();
      return (
        panel.clientWidth + 1 >= panel.scrollWidth &&
        box.left >= 0 &&
        box.right <= innerWidth + 1 &&
        box.top >= 0 &&
        box.bottom <= innerHeight + 1 &&
        !node.innerHTML.includes('fixture-secret')
      );
    }),
  );
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/clone-' + label + '.webp',
      type: 'webp',
      quality: 92,
    });
};
const load = async () => {
  await page.goto(base + '/repository/' + state.project.id);
  await visible('main header h1');
};
const copy = async (source, expected) => {
  await click(source + ' + button');
  await page.waitForFunction(
    (expected) => window.copied.at(-1) === expected,
    {},
    expected,
  );
};
try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('request', (req) => {
    if (new URL(req.url()).hostname.endsWith('example.test'))
      errors.push('remote host contacted');
  });
  await page.evaluateOnNewDocument(setup, host);
  await mockProxy(page, '*/git-proxy/' + host + '/*', respond);
  await page.setViewport({ width: 1240, height: 820 });
  await theme('light');
  await load();
  await page.focus(trigger);
  await page.keyboard.press('ArrowDown');
  await visible(menu);
  await visible(menu + ' [aria-pressed=true]:focus');
  await shot('https');
  assert.equal(await text(address), project.http_url_to_repo);
  await copy(address, project.http_url_to_repo);
  await copy(command, 'git clone -- "' + project.http_url_to_repo + '"');
  assert.equal(await page.$(native), null);
  await click(ssh);
  await shot('ssh');
  assert.equal(await text(address), project.ssh_url_to_repo);
  await copy(address, project.ssh_url_to_repo);
  await copy(command, 'git clone -- "' + project.ssh_url_to_repo + '"');
  await page.evaluate(() => (window.failCopy = true));
  await click(address + ' + button');
  await page.waitForFunction(
    (selector) =>
      document
        .querySelector(selector + ' + button')
        .title.includes('Could not copy'),
    {},
    address,
  );
  await page.keyboard.press('Escape');
  await gone(menu);
  await visible(trigger + ':focus');
  assert.equal(await page.$(local), null);
  assert.equal(await page.evaluate(() => window.copied.length), 4);
  console.log(
    '✓ GitLab HTTPS and SSH clone URLs, quoted commands, clipboard errors and keyboard focus',
  );
  state.project = {
    ...project,
    id: 78,
    http_url_to_repo: 'https://admin:fixture-secret@host/portal.git',
    ssh_url_to_repo: 'git@host:another/project.git',
  };
  await load();
  assert.equal(await page.$(trigger), null);
  state.project = {
    ...project,
    id: 79,
    http_url_to_repo: 'http://clone.example.test/platform/web/portal.git',
    ssh_url_to_repo: undefined,
  };
  await load();
  await click(trigger);
  await visible(menu + ' .gh-error');
  assert.equal(await page.$(ssh), null);
  await shot('http');
  await click('main header h1');
  await gone(menu);
  console.log(
    '✓ No unsafe fallback URL, disabled protocols and explicit HTTP warning',
  );
  state.project = { ...project };
  await page.evaluate(() => localStorage.setItem('cloneNative', 'yes'));
  await theme('dark');
  await load();
  await visible(local);
  await click(trigger);
  await visible(native + ':enabled');
  await shot('native');
  await page.evaluate(() => (window.nativeError = true));
  await click(native);
  await visible(menu + ' [role=alert]');
  await page.evaluate(() => {
    window.nativeError = false;
    window.nativeGate = Promise.withResolvers();
  });
  await click(ssh);
  await click(native);
  await visible(native + ':disabled');
  await visible(localButton + ':disabled');
  await page.evaluate(() => window.nativeGate.resolve());
  await visible(native + ':enabled');
  await visible(local + ' button [title="/work/portal"]');
  await shot('saved');
  const requests = await page.evaluate(() => window.nativeActions);
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1], {
    connectionId: 'test',
    projectId: 77,
    gitlabUrl: 'https://' + host + '/root',
    projectPath: project.path_with_namespace,
    correctToken: true,
  });
  await page.keyboard.press('Escape');
  await gone(menu);
  await page.evaluate(() => (window.cancelClone = true));
  await click(localButton);
  await visible(localButton + ':enabled');
  assert.equal(await page.evaluate(() => window.nativeActions.length), 3);
  console.log(
    '✓ Native project clone uses the authenticated server, shares the busy state and refreshes local copies',
  );
  await page.setViewport({ width: 320, height: 650, hasTouch: true });
  for (const lang of ['ru', 'en', 'fr', 'zh-CN']) {
    await page.evaluate(
      (lang) => localStorage.setItem('githome.language', lang),
      lang,
    );
    await theme(['ru', 'fr'].includes(lang) ? 'dark' : 'light');
    await load();
    await click(trigger);
    await visible(native);
    assert.ok(
      await page.$eval(trigger, (button) => {
        const controls = button
          .closest('header')
          .querySelectorAll('button[aria-haspopup=dialog]');
        return Array.from(controls).every(
          (item) =>
            Math.abs(
              item.getBoundingClientRect().top -
                button.getBoundingClientRect().top,
            ) < 1,
        );
      }),
    );
    await click(ssh);
    await shot('mobile-' + lang);
    await copy(address, project.ssh_url_to_repo);
    await page.keyboard.press('Escape');
    await gone(menu);
  }
  assert.deepEqual(state.writes, []);
  assert.deepEqual(errors, []);
  console.log(
    '✓ Clone actions at 320px in four languages, both themes and no network writes',
  );
} catch (error) {
  console.error(
    page.url(),
    errors,
    state.writes,
    await page.evaluate(() => ({
      title: document.querySelector('main header h1')?.textContent,
      button: !!document.querySelector('[data-project-clone]'),
      panels: document.querySelectorAll('[data-project-addresses]').length,
      focus: document.activeElement?.tagName,
    })),
  );
  throw error;
} finally {
  await browser.close();
}
