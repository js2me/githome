import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

// Run against dev:pipelines-demo. All writes are intercepted.
const origin = process.env.GITHOME_PIPELINES_DEMO_URL ?? 'http://127.0.0.1:18438';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  const errors = [],
    writes = [];
  const schedules = [
    {
      id: 42,
      ref: 'master',
      description: 'Nightly',
      cron: '0 0 * * *',
      cron_timezone: 'UTC',
      active: true,
    },
  ];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument(() => localStorage.setItem('githome.language', 'en'));
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const { pathname } = new URL(req.url());
    if (pathname.includes('/pipeline_schedules') || req.method() === 'DELETE') {
      if (req.method() !== 'GET') writes.push([req.method(), pathname, req.postData()]);
      if (req.method() === 'DELETE') {
        if (pathname.endsWith('pipeline_schedules/42')) schedules.length = 0;
        return req.respond({ status: 204 });
      }
      return req.respond({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(schedules),
      });
    }
    return req.continue();
  });
  page.setDefaultTimeout(10000);
  const click = async (text) => {
    const button = await page.waitForFunction(
      (label) =>
        [...document.querySelectorAll('button')].find(
          (b) => b.offsetWidth && !b.disabled && b.innerText.trim() === label,
        ),
      {},
      text,
    );
    await button.asElement().click();
  };
  try {
    await page.goto(origin);
    await click('Schedules');
    await click('Edit settings');
    await page.click('[name=active]');
    await click('Save');
    await click('Delete');
    assert.equal(writes.length, 1);
    assert.equal(JSON.parse(writes[0][2]).active, false);
    await click('Confirm');
    await page.waitForFunction(() => document.body.innerText.includes('No schedules'));
    await click('Close');
    await page.click('.pipeline-open');
    await click('Delete pipeline');
    assert.equal(writes.length, 2);
    await click('Confirm');
    await page.waitForSelector('dialog[open]', { hidden: true });
    assert.deepEqual(
      writes.map(([method, path]) => [method, path.split('/').slice(-2).join('/')]),
      [
        ['PUT', 'pipeline_schedules/42'],
        ['DELETE', 'pipeline_schedules/42'],
        ['DELETE', 'pipelines/54325406'],
      ],
    );
    assert.deepEqual(errors, []);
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
