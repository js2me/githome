async function flushCache(page) {
  // Serialize a read behind the writes queued by the visible queries.
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('githome.offline.v1');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('queries');
    tx.objectStore('queries').count();
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  });
}

async function checkProxyOutage({ page, base, check, outage, screenshotDir }) {
  // GitLab delivers metadata for the next push just before the connection drops.
  // The OS still reports a working Wi-Fi connection throughout.
  outage.head = 'next-head';
  outage.mode = 'except-detail';
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyR');
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.body.textContent.includes('Original review diff') &&
    !document.body.textContent.includes('Обновляем данные'));
  const savedReviewVisible = () => navigator.onLine &&
    document.querySelectorAll('.git-diff > article').length === 2 &&
    document.querySelector('.mr-files-sidebar')?.textContent.includes('added-before.ts');
  check('a 502 keeps the previous tree and diff during refresh', await page.evaluate(savedReviewVisible));
  outage.mode = 'all';
  let failedAttempts = 0;
  const attemptsExhausted = page.waitForResponse(response =>
    response.status() === 502 && response.url().includes('/171/diffs_batch.json') &&
    ++failedAttempts === 2, { timeout: 10_000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await attemptsExhausted;
  await page.waitForFunction(() => document.body.textContent.includes('Original review diff'));
  await page.waitForNetworkIdle();
  check('reopening after a push restores the last complete diff while GitLab returns 502',
    await page.evaluate(savedReviewVisible));
  check('a stale diff is identified, without duplicate API errors or a loading placeholder',
    await page.evaluate(() => document.body.textContent.includes('Сохранённая версия') &&
      document.querySelector('.workbench-tools')?.textContent.includes('Сбой связи') &&
      document.querySelector('.mr-merge-action')?.disabled &&
      document.querySelector('.mr-review-actions button')?.disabled &&
      new URL(document.querySelector('.changes-file-tree__header a').href).searchParams.get('commit') === 'pushed-head' &&
      !/Ошибка API GitLab|Не удалось загрузить все пайплайны|Подготавливаем diff/.test(document.body.textContent)));
  if (screenshotDir) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({ path: `${screenshotDir}/offline-review.png` });
  }
  await page.setViewport({ width: 390, height: 844 });
  await page.waitForSelector('.mr-files-inner', { hidden: true, timeout: 5000 });
  check('the saved diff label stays visible when the mobile drawer is closed',
    await page.$eval('.mr-header-diff-stats', stats => stats.innerText.includes('Сохранённая версия') &&
      stats.getBoundingClientRect().right <= innerWidth && document.documentElement.scrollWidth <= innerWidth));
  if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/offline-mobile.png` });
  await page.setViewport({ width: 1280, height: 800 });
  outage.mode = false;
  await page.waitForFunction(() => document.querySelectorAll('.git-diff > article').length === 1 &&
    !document.body.textContent.includes('Сохранённая версия') &&
    !document.querySelector('.workbench-tools')?.textContent.includes('Сбой связи'), { timeout: 40_000 });
  check('the current patch replaces the saved one without a browser online event', true);

  outage.mode = 'except-detail';
  await page.goto(`${base}/repository/1/merge-requests/159`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.textContent.includes('Изменения этой версии не сохранены'));
  check('a first diff failure is distinct from an empty or loading patch',
    await page.evaluate(() => document.querySelector('#mr-files-heading')?.textContent.trim() === 'Изменения' &&
      !document.querySelector('.changes-file-tree__count') &&
      !document.querySelector('.mr-overview-changes [role="alert"]') &&
      !document.body.textContent.includes('Подготавливаем diff')));
  outage.mode = false;
}

async function checkOfflineFiles({ page, base, check, outage, filePath }) {
  const query = new URLSearchParams({ branch: 'main', file: filePath });
  await page.goto(`${base}/repository/1/files?${query}`, { waitUntil: 'domcontentloaded' });
  const fileVisible = () => document.querySelector('.repository-files-tree [aria-current="true"]')
    ?.textContent.includes('summary.tsx') && document.querySelector('.repository-file-content')?.textContent.includes('platform.set');
  await page.waitForFunction(fileVisible);
  await flushCache(page);
  const override = await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
  });
  const requests = [];
  const capture = request => {
    if (request.url().includes('/git-proxy/')) requests.push(new URL(request.url()).pathname);
  };
  page.on('request', capture);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.removeScriptToEvaluateOnNewDocument(override.identifier);
  await page.waitForFunction(fileVisible, { timeout: 10_000 });
  const selectFile = name => page.evaluate(name => {
    const file = [...document.querySelectorAll('.repository-files-tree button')]
      .find(button => button.textContent.trim() === name);
    file.click();
  }, name);
  await selectFile('unopened.ts');
  await page.waitForFunction(() => document.querySelector('.repository-file-content [role="status"]')
    ?.textContent.includes('Данные не сохранены'), { timeout: 5000 });
  check('an uncached file shows its offline state without displaying the previous file',
    !await page.evaluate(() => document.querySelector('.repository-file-content')?.textContent.includes('platform.set')));
  await selectFile('summary.tsx');
  await page.waitForFunction(fileVisible, { timeout: 5000 });
  page.off('request', capture);
  check('offline reload restores the expanded folders and file without GitLab requests',
    !requests.length, requests.join('\n'));
  outage.mode = 'all';
  const failRead = path => page.waitForResponse(response =>
    response.status() === 502 && new URL(response.url()).pathname.includes(path));
  const failedReads = Promise.all([failRead('/repository/tree'), failRead('/repository/files/')]);
  await page.evaluate(() => {
    delete navigator.onLine;
    window.dispatchEvent(new Event('online'));
  });
  await failedReads;
  await page.waitForFunction(() => document.querySelector('.workbench-tools')?.textContent.includes('Сбой связи'));
  check('a failed reconnect leaves the selected file and folder tree visible', await page.evaluate(fileVisible));
}

async function checkSavedLists({ page, base, check, outage, filePath }) {
  outage.mode = false;
  const list = '/repository/1/merge-requests';
  const row = 'main button[aria-label^="Открыть !1 "]';
  const open = path => page.goto(base + path, { waitUntil: 'domcontentloaded' });
  const homeReady = () => document.querySelector('.home-request-row') &&
    document.querySelector('.home-project-row');
  await open('/');
  await page.waitForFunction(homeReady);
  await flushCache(page);
  await open(list);
  await page.waitForSelector(row);
  await flushCache(page);
  await page.locator(row).click();
  await page.waitForFunction(() => document.querySelector('.changes-file-tree__count')?.textContent === '0');
  check('a confirmed empty diff still displays zero and links to the code',
    await page.$eval('.changes-file-tree__header a', link => link.textContent === 'Код' &&
      new URL(link.href).searchParams.get('commit') === 'abc123'));

  outage.mode = 'all';
  const failed = page.waitForResponse(response => response.status() === 502 &&
    new URL(response.url()).pathname.endsWith('/projects/1/merge_requests'));
  await open(list);
  await failed;
  await page.waitForSelector(row);
  await page.waitForFunction(() => document.querySelector('.workbench-tools')?.textContent.includes('Сбой связи'));
  check('the project MR list survives a proxy outage without a second error banner',
    !await page.$('section[aria-labelledby="mr-list-heading"] [role="alert"]'));

  const override = await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
  });
  const requests = [];
  const capture = request => {
    if (request.url().includes('/git-proxy/')) requests.push(new URL(request.url()).pathname);
  };
  page.on('request', capture);
  await open(list);
  await page.waitForSelector(row);
  await page.click('[data-mr-list-filter="closed"]');
  await page.waitForFunction(() => document.querySelector('section[aria-labelledby="mr-list-heading"] [role="status"]')
    ?.textContent.includes('Данные не сохранены'));
  await page.click('[data-mr-list-filter="opened"]');
  await page.waitForSelector(row);
  check('an uncached MR filter is distinct from an empty list and switching back restores the saved rows', true);
  await open('/');
  await page.removeScriptToEvaluateOnNewDocument(override.identifier);
  await page.waitForFunction(homeReady);
  await page.click('.home-scope[aria-pressed="false"]');
  await page.select('.home-project-category', 'starred');
  await page.waitForFunction(() => ['.home-review', '.home-projects'].every(selector =>
    document.querySelector(selector)?.textContent.includes('Данные не сохранены')));
  check('offline home restores projects and review requests, and identifies unsaved tabs without requests',
    !requests.length && !await page.$('.home-review [role="alert"], .home-projects [role="alert"]'), requests.join('\n'));

  const openLink = async path => {
    await page.click('.workbench-command');
    await page.waitForFunction(() => document.activeElement?.matches('dialog[open][aria-labelledby="command-palette-title"] input'));
    await page.keyboard.type('https://gitlab.mock/group/alpha/-/' + path);
    await page.keyboard.press('Enter');
  };
  await openLink('merge_requests/171');
  await page.waitForFunction(() => location.pathname.endsWith('/merge-requests/171') &&
    document.querySelector('.git-diff > article'), { timeout: 5000 });
  check('the command palette opens a saved MR by URL without GitLab', !requests.length, requests.join('\n'));
  await openLink('blob/main/' + filePath);
  await page.waitForFunction(() => location.pathname.endsWith('/files') &&
    document.querySelector('.repository-file-content')?.textContent.includes('platform.set'), { timeout: 5000 });
  check('a nested GitLab file URL opens the saved source offline', !requests.length, requests.join('\n'));
  await openLink('merge_requests/169');
  await page.waitForFunction(() => document.querySelector('.palette-error')?.textContent.includes('Нет сети'));
  page.off('request', capture);
  check('an uncached MR reports offline without sending requests', !requests.length, requests.join('\n'));
  outage.mode = false;
  await page.evaluate(() => {
    delete navigator.onLine;
    window.dispatchEvent(new Event('online'));
  });
  await page.waitForSelector('.palette-error', { hidden: true, timeout: 5000 });
  check('reconnecting clears the offline error and keeps the pasted MR link',
    await page.evaluate(() => document.activeElement?.value === 'https://gitlab.mock/group/alpha/-/merge_requests/169'));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname.endsWith('/merge-requests/169'), { timeout: 5000 });
  check('the same link opens on retry after reconnecting', true);
}

async function checkSlowStorage({ page, base, check }) {
  // Hold IndexedDB past the startup timeout. Release it only once the offline
  // screen has mounted, so the check also exercises already observed queries.
  const override = await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = (name, ...args) => {
      const request = open(name, ...args);
      if (name === 'githome.offline.v1') {
        request.addEventListener('success', event => {
          event.stopImmediatePropagation();
          window.finishOpeningCache = () => request.onsuccess(event);
        }, { once: true });
      }
      return request;
    };
  });
  await page.goto(base + '/repository/1/merge-requests/171', { waitUntil: 'domcontentloaded' });
  await page.removeScriptToEvaluateOnNewDocument(override.identifier);
  await page.waitForFunction(() => window.finishOpeningCache &&
    document.body.textContent.includes('Этот МР ещё не сохранён'), { timeout: 9000 });
  await page.evaluate(() => window.finishOpeningCache());
  await page.waitForSelector('.git-diff > article', { timeout: 5000 });
  check('a late offline cache restores an already mounted review without another restart',
    !await page.evaluate(() => document.body.textContent.includes('Этот МР ещё не сохранён')));
}

export async function checkOfflineRecovery(options) {
  await checkProxyOutage(options);
  await checkOfflineFiles(options);
  await checkSavedLists(options);
  await checkSlowStorage(options);
}
