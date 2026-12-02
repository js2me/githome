import assert from 'node:assert/strict';

export async function checkGroupTreeKeyboard({ page, base, check }) {
  const tree = '.group-workspace';
  const frontend = `${tree} a[title="oneui/frontend"]`;
  const delivery = `${tree} a[title="oneui/frontend/delivery"]`;
  const nestedProject = `${tree} a[href^="/repository/3?"]`;
  const project = `${tree} a[href^="/repository/4?"]`;
  const options = { visible: true, timeout: 5000 };
  const viewport = page.viewport();
  const expectFocus = async selector => {
    assert.ok(await page.$eval(selector, row => row === document.activeElement),
      `Expected focus on ${selector}`);
  };
  const press = async (key, selector) => {
    await page.keyboard.press(key);
    await expectFocus(selector);
  };

  try {
    await page.setViewport({ width: 960, height: 200 });
    await page.goto(`${base}/group/oneui`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(frontend, options);
    await press('ArrowDown', frontend);
    await press('ArrowUp', frontend);

    await press('ArrowRight', frontend);
    await page.waitForSelector(delivery, options);
    await press('ArrowDown', delivery);
    await press('ArrowRight', delivery);
    await page.waitForSelector(nestedProject, options);
    await press('ArrowRight', nestedProject);

    await press('ArrowDown', project);
    await press('ArrowDown', project);
    assert.ok(await page.$eval(project, link => link.getBoundingClientRect().bottom <= innerHeight));
    await press('ArrowUp', nestedProject);
    await press('ArrowLeft', delivery);
    await press('ArrowLeft', delivery);
    await page.waitForSelector(nestedProject, { hidden: true, timeout: 5000 });
    await press('ArrowDown', project);
    await press('ArrowLeft', frontend);
    await press('ArrowLeft', frontend);
    await page.waitForSelector(delivery, { hidden: true, timeout: 5000 });
    assert.ok(await page.$eval(frontend, link => link.getBoundingClientRect().top >=
      document.querySelector('.workbench-header').getBoundingClientRect().bottom));
    assert.equal(new URL(page.url()).pathname, '/group/oneui');
    check('group tree arrows focus visible rows and expand and collapse subgroups in place', true);

    await press('ArrowRight', frontend);
    await page.waitForSelector(delivery, options);
    await press('ArrowRight', delivery);
    await press('ArrowDown', project);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.pathname === '/repository/4', { timeout: 5000 });
    check('Enter on a focused group tree project opens the repository', true);
  } catch (error) {
    check('group tree keyboard navigation', false, error.stack ?? String(error));
  } finally {
    if (viewport) await page.setViewport(viewport);
  }
}
