import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE ?? 'en';
const strings = JSON.parse(
  await readFile(
    new URL('../../../src/shared/lib/i18n/locales/' + lang + '.json', import.meta.url),
    'utf8',
  ),
);
export async function checkGroup({ group, prefix, override }, check) {
  const state = { allowed: true, skip: false };
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();
  const errors = [],
    writes = [];
  const dialog = 'dialog.resource-dialog[open]';
  const prompt = 'dialog.resource-prompt[open]';
  const submit = dialog + ' [type=submit]';

  const click = (selector) => page.locator(selector).click();

  const visible = (selector) => page.waitForSelector(selector, { visible: true });
  const gone = (selector) => page.waitForSelector(selector, { hidden: true });
  const message = (selector) => page.$eval(selector, (el) => el.innerText);
  const section = async (name) => {
    if (await page.$eval('.resource-nav-trigger', (node) => !!node.getClientRects().length))
      await click('.resource-nav-trigger');
    await click(dialog + ' [data-section=' + name + ']');
  };
  const screen = async (name) => {
    if (process.env.GITHOME_SCREENSHOTS)
      await page.screenshot({
        path: process.env.GITHOME_SCREENSHOTS + '/' + prefix + '-' + name + '-' + lang + '.webp',
      });
  };
  const accept = () => click(prompt + ' footer button:last-child');
  const open = async () => {
    await click('.group-workspace button[aria-label="' + strings['management.group'] + '"]');
    if (state.allowed) await visible(submit);
    else await page.waitForSelector(dialog + ' [data-section=actions]');
  };
  const close = async () => {
    await click(dialog + ' footer button[type=button]');
    await gone(dialog);
  };
  const fits = async () => {
    for (const selector of [dialog, '.resource-body', prompt]) {
      if (!(await page.$(selector))) continue;
      assert.ok(
        await page.$eval(
          selector,
          (node) =>
            node.scrollWidth <= node.clientWidth &&
            node.getBoundingClientRect().left >= 0 &&
            node.getBoundingClientRect().right <= innerWidth,
        ),
        selector,
      );
    }
  };
  async function start() {
    page.setDefaultTimeout(15000);
    page.on('pageerror', (error) => errors.push(error.stack));
    await page.setViewport({ width: 1280, height: 820 });
    await page.evaluateOnNewDocument((lang) => {
      const account = {
        id: 'team',
        provider: 'gitlab',
        gitToken: 'fixture',
        gitlabUrl: 'https://policy.example.test',
      };
      localStorage.setItem('githome.language', lang);
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({ items: [account], activeId: account.id }),
      );
    }, lang);
    await mockProxy(page, '*/git-proxy/*', (req) => {
      const url = new URL(req.url());
      const path = decodeURIComponent(url.pathname.split('/api/v4')[1] ?? '');
      const method = req.method();
      let data = [],
        status = 200;
      if (url.pathname.endsWith('/api/graphql')) {
        const { query } = JSON.parse(req.postData());
        if (query.includes('GroupManagement'))
          data = {
            data: {
              subject: {
                id: 'gid://gitlab/Group/8',
                userPermissions: { edit: state.allowed },
                markedForDeletion: false,
                isSelfDeletionScheduled: false,
                isSelfDeletionInProgress: false,
              },
            },
          };
        else data = { data: {} };
      }
      if (path === '/user') data = { id: 1, username: 'dev', name: 'Developer' };
      if (path === '/groups/platform' || path === '/groups/8') data = group;
      if (path && method !== 'GET') {
        const body = JSON.parse(req.postData() || '{}');
        writes.push([method, path, body]);
        if (path === '/groups/8' && method === 'PUT' && !state.skip) Object.assign(group, body);
      }
      const result = override?.({ path, method, data, status, writes });
      if (result) ({ data, status = 200 } = result);
      return req.respond({ status, contentType: 'application/json', body: JSON.stringify(data) });
    });
    await page.goto(base + '/group/platform');
  }
  try {
    await start();
    await check({
      state,
      strings,
      page,
      errors,
      writes,
      dialog,
      prompt,
      submit,
      click,
      visible,
      gone,
      message,
      section,
      screen,
      accept,
      open,
      close,
      fits,
    });
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(
      writes,
      errors,
      await page.evaluate(() => document.body.innerText.slice(-950)).catch(() => {}),
    );
    await screen('failed').catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
}
