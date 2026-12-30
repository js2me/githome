import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

// Run against dev:pipelines-demo. All writes are intercepted.
const origin =
  process.env.GITHOME_PIPELINES_DEMO_URL ?? 'http://127.0.0.1:18438';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  const errors = [],
    writes = [];
  let forbidden = false;
  const runRequest = Promise.withResolvers();
  const schedules = [
    {
      id: 42,
      ref: 'master',
      description: 'Nightly',
      cron: '0 0 * * *',
      cron_timezone: 'UTC',
      active: true,
      owner: { id: 9, username: 'anna' },
    },
  ];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument(() =>
    localStorage.setItem('githome.language', 'en'),
  );
  await page.setRequestInterception(true);
  const intercept = (req) => {
    const { pathname } = new URL(req.url());
    if (pathname.includes('/pipeline_schedules') || req.method() === 'DELETE') {
      if (req.method() !== 'GET')
        writes.push([req.method(), pathname, req.postData()]);
      if (forbidden && req.method() === 'GET')
        return req.respond({ status: 403, body: 'Forbidden' });
      if (req.method() === 'DELETE') {
        if (pathname.endsWith('pipeline_schedules/42')) schedules.length = 0;
        return req.respond({ status: 204 });
      }
      if (pathname.endsWith('/pipeline_schedules/42/play')) {
        void runRequest.promise.then(() =>
          req.respond({
            status: 200,
            contentType: 'application/json',
            body: '{}',
          }),
        );
        return;
      }
      if (req.method() === 'PUT')
        Object.assign(schedules[0], JSON.parse(req.postData()));
      if (pathname.endsWith('/take_ownership'))
        schedules[0].owner = { id: 9, username: 'anna' };
      return req.respond({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          pathname.endsWith('/pipeline_schedules') ? schedules : schedules[0],
        ),
      });
    }
    return req.continue();
  };
  page.on('request', intercept);
  page.setDefaultTimeout(10000);
  const click = async (text) => {
    const button = await page.waitForFunction(
      (label) =>
        [
          ...(
            [...document.querySelectorAll('dialog[open]')].at(-1) ?? document
          ).querySelectorAll('button'),
        ].find(
          (b) => b.offsetWidth && !b.disabled && b.innerText.trim() === label,
        ),
      {},
      text,
    );
    await button.asElement().click();
  };
  try {
    // Give the pipelines page real in-app history entries on both sides.
    await page.goto(origin + '/repository/77/environments');
    const openTab = async (name) => {
      const button = await page.waitForSelector(`button[title="${name}"]`, {
        visible: true,
      });
      await button.evaluate((el) => el.click());
    };
    await openTab('Pipelines');
    await page.waitForSelector('.pipeline-heading');
    const pipelinesUrl = page.url();
    await openTab('Environments');
    await page.waitForFunction(() =>
      location.pathname.endsWith('/environments'),
    );
    await page.evaluate(() => history.back());
    await page.waitForFunction(
      (url) => location.href === url,
      {},
      pipelinesUrl,
    );
    await click('Schedules');

    const wait = (selector) =>
      page.waitForSelector(selector, { visible: true });
    const modal = '.schedule-dialog[open]';
    const titleVisible = async (expected) => {
      const heading = await page.evaluate(() => {
        const node = [...document.querySelectorAll('dialog[open]')]
          .at(-1)
          ?.querySelector('h2');
        const rect = node?.getBoundingClientRect();
        if (
          !node ||
          rect.width < 20 ||
          rect.height < 8 ||
          rect.right > innerWidth ||
          rect.left < 0
        )
          return null;
        return node.innerText;
      });
      assert.equal(heading, expected);
    };
    const action = (label) => page.click('[aria-label="' + label + ' · #42"]');
    const visibleSchedules = () =>
      wait('.schedule-row [data-edit-schedule]:enabled');
    const protectedFromReload = () =>
      page.evaluate(
        () =>
          !window.dispatchEvent(
            new Event('beforeunload', { cancelable: true }),
          ),
      );
    const prompt = modal + ' dialog[open]';
    await visibleSchedules();
    await page.click('[data-edit-schedule]');
    await wait('[name=cron]');
    assert.ok(!(await protectedFromReload()));
    await page.select('.schedule-frequency select', '0 9 * * 1-5');
    assert.ok(await protectedFromReload());
    await page.select('.schedule-frequency select', '0 0 * * *');
    assert.ok(!(await protectedFromReload()));
    await page.click('[name=active]');
    assert.ok(await protectedFromReload());
    await page.evaluate(() => history.back());
    await wait(prompt);
    assert.equal(page.url(), pipelinesUrl);
    await click('Cancel');
    await page.waitForFunction(
      () => !document.querySelector('.schedule-dialog dialog'),
    );
    assert.equal(await page.$eval('[name=active]', (el) => el.checked), false);
    await page.evaluate(() => history.forward());
    await wait(prompt);
    await click('Discard');
    await page.waitForFunction(() =>
      location.pathname.endsWith('/environments'),
    );
    assert.ok(!(await protectedFromReload()));
    await page.evaluate(() => history.back());
    await click('Schedules');
    await visibleSchedules();
    await click('New schedule');
    await page.type('[name=description]', 'Unsaved');
    assert.ok(await protectedFromReload());
    const warning = new Promise((resolve) =>
      page.once('dialog', async (dialog) => {
        await dialog.dismiss();
        resolve(dialog.type());
      }),
    );
    await page.evaluate(() => location.reload());
    assert.equal(await warning, 'beforeunload');
    assert.equal(
      await page.$eval('[name=description]', (el) => el.value),
      'Unsaved',
    );
    await page.click('.schedule-dialog .gh-dialog-head [aria-label=Close]');
    await wait(prompt);
    await click('Discard');
    await page.waitForSelector(modal, { hidden: true });
    assert.ok(!(await protectedFromReload()));
    forbidden = true;
    await click('Schedules');
    await wait('.schedule-list [role=alert]');
    assert.equal(await page.$('.schedule-row'), null);
    forbidden = false;
    await click('Refresh');
    await visibleSchedules();
    await page.type('.schedule-tools input', 'master');
    assert.equal((await page.$$('.schedule-row')).length, 1);
    await page.type('.schedule-tools input', 'x');
    await wait('.schedule-empty');
    await page.keyboard.press('Escape');
    if (!(await page.$(modal))) await click('Schedules');
    await visibleSchedules();
    await page.click('[data-edit-schedule]');
    await wait('[name=cron]');
    assert.equal(
      await page.$eval('.schedule-frequency select', (e) => e.value),
      '0 0 * * *',
    );
    await page.select('.schedule-frequency select', '0 9 * * 1-5');
    assert.equal(
      await page.$eval('[name=cron]', (e) => e.value),
      '0 9 * * 1-5',
    );
    await page.click('[name=active]');
    await page.keyboard.press('Escape');
    await wait('dialog[open] dialog[open]');
    await click('Cancel');
    await page.waitForSelector('dialog[open] dialog[open]', { hidden: true });
    assert.equal(
      await page.$eval('[name=cron]', (e) => e.value),
      '0 9 * * 1-5',
    );
    assert.equal(writes.length, 0);
    await click('Save');
    await visibleSchedules();
    assert.ok(!(await protectedFromReload()));
    assert.equal(writes.length, 1);
    const update = JSON.parse(writes[0][2]);
    assert.equal(update.active, false);
    assert.equal(update.cron, '0 9 * * 1-5');
    assert.deepEqual(Object.keys(update).sort(), ['active', 'cron']);
    assert.ok(await page.$('.schedule-title [data-active="false"]'));

    await action('Run now');
    await wait('dialog[open] dialog[open]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog[open] dialog[open]', { hidden: true });
    assert.equal(writes.length, 1);
    await action('Run now');
    await wait('dialog[open] dialog[open]');
    schedules[0].ref = 'production';
    schedules[0].owner = { id: 10, username: 'max' };
    await click('Run now');
    await wait('.schedule-list [role=alert]');
    assert.equal(writes.length, 1);
    assert.equal(await page.$('.schedule-row'), null);
    await click('Refresh');
    await wait('.schedule-row');
    assert.equal(await page.$('[data-edit-schedule]'), null);
    assert.ok(await page.$('.schedule-row code::-p-text(production)'));
    await action('Run now');
    await wait('dialog[open] dialog[open]');
    const running = page.waitForRequest((req) =>
      new URL(req.url()).pathname.endsWith('/pipeline_schedules/42/play'),
    );
    await click('Run now');
    await running;
    assert.ok(await protectedFromReload());
    await page.evaluate(() => {
      window.addEventListener(
        'popstate',
        () => {
          window.attemptedBack = true;
        },
        { once: true },
      );
      history.back();
    });
    await page.waitForFunction(
      (url) => window.attemptedBack && location.href === url,
      {},
      pipelinesUrl,
    );
    assert.ok(await page.$(modal + ' .gh-dialog-head button:disabled'));
    assert.equal(await page.$(prompt), null);
    runRequest.resolve();
    await wait('.schedule-row button:enabled');
    assert.ok(!(await protectedFromReload()));
    await action('Actions');
    await wait('.schedule-options');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.schedule-options', { hidden: true });
    assert.ok(await page.$(modal));
    await action('Actions');
    await click('Take ownership');
    await wait('dialog[open] dialog[open]');
    assert.equal(writes.length, 2);
    await click('Take ownership');
    await visibleSchedules();
    assert.equal(writes.length, 3);
    await page.setViewport({ width: 320, height: 660 });
    assert.ok(await page.$eval(modal, (e) => e.scrollWidth <= e.clientWidth));
    await titleVisible('Schedules');
    await page.click('[data-edit-schedule]');
    await wait('[name=cron]');
    await titleVisible('Edit schedule');
    await click('Cancel');
    await visibleSchedules();
    await wait('[data-edit-schedule="42"]:focus');
    await action('Actions');
    await click('Delete schedule');
    await wait('dialog[open] dialog[open]');
    await titleVisible('Delete schedule · #42');
    assert.equal(writes.length, 3);
    await click('Delete schedule');
    await wait('.schedule-empty');
    await click('New schedule');
    await wait('[name=cron]');
    await titleVisible('New schedule');
    assert.ok(await page.$eval(modal, (e) => e.scrollWidth <= e.clientWidth));
    await page.type('[name=description]', 'Morning smoke');
    await page.select('.schedule-frequency select', '0 * * * *');
    await click('Save');
    await wait('.schedule-empty');
    assert.equal(writes.length, 5);
    assert.equal(JSON.parse(writes[4][2]).description, 'Morning smoke');
    await page.click('.schedule-dialog .gh-dialog-head [aria-label=Close]');
    await page.setViewport({ width: 1440, height: 900 });
    await page.click('.pipeline-open');
    const trigger = '[aria-label="Delete pipeline"]';
    await wait(trigger);
    await page.click(trigger);
    await wait('dialog[open] dialog[open]');
    await click('Cancel');
    await page.waitForSelector('dialog[open] dialog[open]', { hidden: true });
    assert.equal(writes.length, 5);
    await page.click(trigger);
    await click('Delete');
    await page.waitForSelector('dialog[open]', { hidden: true });
    assert.deepEqual(
      writes.map(([method, path]) => [
        method,
        path.split('/projects/77/').pop(),
      ]),
      [
        ['PUT', 'pipeline_schedules/42'],
        ['POST', 'pipeline_schedules/42/play'],
        ['POST', 'pipeline_schedules/42/take_ownership'],
        ['DELETE', 'pipeline_schedules/42'],
        ['POST', 'pipeline_schedules'],
        ['DELETE', 'pipelines/54325406'],
      ],
    );
    assert.deepEqual(errors, []);

    const context = await browser.createBrowserContext();
    const reporter = await context.newPage();
    reporter.setDefaultTimeout(10000);
    reporter.on('pageerror', (error) => errors.push(error.message));
    await reporter.evaluateOnNewDocument(() =>
      localStorage.setItem('githome.language', 'en'),
    );
    schedules.push({
      id: 43,
      ref: 'master',
      description: 'Observer test',
      active: true,
      cron: '0 0 * * *',
      cron_timezone: 'UTC',
      owner: { id: 9, username: 'anna' },
    });
    await reporter.setRequestInterception(true);
    reporter.on('request', (req) => {
      const path = new URL(req.url()).pathname;
      if (/\/api\/v4\/projects(?:\/77)?$/.test(path)) {
        const project = {
          id: 77,
          name: 'observability',
          path_with_namespace: 'demo/observability',
          web_url: 'https://gitlab.deploy.demo.invalid/demo/observability',
          default_branch: 'master',
          permissions: { project_access: { access_level: 20 } },
        };
        return req.respond({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(path.endsWith('/77') ? project : [project]),
        });
      }
      return intercept(req);
    });
    await reporter.goto(origin);
    await reporter
      .locator('.pipeline-heading button::-p-text(Schedules)')
      .click();
    await reporter.waitForSelector('.schedule-row');
    assert.equal(
      await reporter.$('.schedule-tools button, .schedule-actions button'),
      null,
    );
    assert.equal(writes.length, 6);
    assert.deepEqual(errors, []);
    await context.close();
    console.log('Pipeline and schedule management passed');
  } catch (error) {
    console.error(
      errors,
      writes,
      await page.evaluate(
        () =>
          document.querySelector('dialog[open]')?.innerText.slice(0, 500) ??
          document.body.innerText.slice(0, 400),
      ),
    );
    throw error;
  }
} finally {
  await browser.close();
}
