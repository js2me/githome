import assert from 'node:assert/strict';

export async function checkGroupTreeColumns({ page, base, check }) {
  const viewport = page.viewport();
  const frontend = '.group-tree-row:has(a[title="oneui/frontend"])';
  const nova = '.group-tree-row:has(a[title="oneui/frontend/nova"])';
  const visible = { visible: true, timeout: 5000 };

  try {
    await page.setViewport({ width: 3840, height: 800 });
    const { identifier } = await page.evaluateOnNewDocument(() => {
      const fetch = window.fetch.bind(window);
      const waitForGroup = new Promise(resolve => { window.releaseGroupMock = resolve; });
      const waitForBranch = new Promise(resolve => { window.releaseBranchMock = resolve; });
      window.fetch = async (input, init) => {
        const path = new URL(input instanceof Request ? input.url : input, location.href).pathname;
        if (path.endsWith('/api/v4/groups/oneui')) await waitForGroup;
        if (path.endsWith('/api/v4/groups/402/projects')) await waitForBranch;
        return fetch(input, init);
      };
    });
    await page.goto(`${base}/group/oneui`, { waitUntil: 'domcontentloaded' });
    await page.removeScriptToEvaluateOnNewDocument(identifier);
    const skeleton = '.group-tree-skeleton';
    await page.waitForSelector(skeleton, visible);
    const placeholderBackground = await page.$eval(
      `${skeleton} .group-tree-skeleton-name > span`,
      mark => getComputedStyle(mark).backgroundColor,
    );
    assert.notEqual(placeholderBackground, 'rgba(0, 0, 0, 0)');
    await page.evaluate(() => window.releaseGroupMock());
    await page.waitForSelector(`${frontend} .group-tree-toggle`, visible);
    assert.equal(await page.$(skeleton), null);
    await page.click(`${frontend} .group-tree-toggle`);
    await page.waitForSelector(`${frontend} + .group-tree-branch ${skeleton}`, visible);
    await page.evaluate(() => window.releaseBranchMock());
    await page.waitForSelector(nova, visible);
    assert.equal(await page.$(skeleton), null);
    check('group and subgroup show a skeleton row until their contents load', true);

    assert.equal(await page.$('.group-tree-path-heading, .group-tree-path'), null);
    for (const [row, iconSize] of [[frontend, 18], [nova, 22]]) {
      const size = await page.$eval(`${row} .group-tree-link`, link => {
        const { width, height } = link.firstElementChild.getBoundingClientRect();
        return { width, height, font: getComputedStyle(link).fontSize };
      });
      assert.deepEqual(size, { width: iconSize, height: iconSize, font: '14px' });
    }

    const texts = (row, field) => page.$eval(`${row} .group-tree-${field}`, cell => {
      const copy = cell.cloneNode(true);
      copy.querySelector('.sr-only')?.remove();
      return copy.textContent.trim();
    });
    assert.equal(await texts(nova, 'description'), 'Mock project nova');
    assert.equal(await texts(nova, 'default-branch'), 'main');
    assert.equal(await texts(nova, 'visibility'), 'Приватный');
    assert.equal(await page.$eval(`${nova} time`, time => time.dateTime), '2026-07-27T10:00:00.000Z');
    assert.equal(await texts(frontend, 'description'), 'Frontend projects');
    assert.equal(await texts(frontend, 'visibility'), 'Внутренний');
    assert.equal(await texts(frontend, 'default-branch'), '—');
    assert.equal(await texts(frontend, 'last-activity'), '—');
    check('group tree shows repository and subgroup metadata without guessing missing values', true);

    for (const [width, columns] of [[3840, 5], [1024, 5], [800, 5], [650, 2], [320, 1]]) {
      await page.setViewport({ width, height: 800 });
      const layout = await page.evaluate((frontend, nova) => {
        const header = document.querySelector('.group-tree-columns');
        const bounds = row => Array.from(row.children)
          .filter(cell => getComputedStyle(cell).display !== 'none')
          .map(cell => {
            const { x, width } = cell.getBoundingClientRect();
            return [x, width];
          });
        return {
          header: bounds(header),
          frontend: bounds(document.querySelector(frontend)),
          nova: bounds(document.querySelector(nova)),
          width: header.getBoundingClientRect().width,
          overflows: document.documentElement.scrollWidth > innerWidth,
          descriptionVisible: getComputedStyle(header.querySelector('.group-tree-description')).display !== 'none',
        };
      }, frontend, nova);
      assert.equal(layout.header.length, columns, `${width}px column count`);
      assert.deepEqual(layout.frontend, layout.header, `${width}px subgroup alignment`);
      assert.deepEqual(layout.nova, layout.header, `${width}px nested project alignment`);
      assert.equal(layout.overflows, false, `${width}px horizontal overflow`);
      assert.equal(layout.descriptionVisible, columns > 1, `${width}px description visibility`);
      if (columns > 1) assert.ok(layout.header[0][1] <= layout.width / 2);
    }
    check('group tree keeps the name column compact and aligns nested rows across viewport widths', true);

    await page.goto(`${base}/group/oneui%2Ffrontend`, { waitUntil: 'domcontentloaded' });
    const groupLink = '.group-workspace-summary button[aria-label="Скопировать ссылку"]';
    await page.waitForSelector(groupLink, visible);
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: async (text) => { window.copiedText = text; },
      });
    });
    await page.click(groupLink);
    await page.waitForFunction(
      () => window.copiedText === 'https://gitlab.mock/oneui/frontend',
      { timeout: 3000 },
    );
    check('group header copies the current GitLab group URL', true);
  } catch (error) {
    check('group tree columns', false, error.stack ?? String(error));
  } finally {
    if (viewport) await page.setViewport(viewport);
  }
}
