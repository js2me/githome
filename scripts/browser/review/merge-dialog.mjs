export async function checkMergeDialog({ page, browser, base, check, screenshotDir, mock }) {
  const header = 'header[aria-label="Сводка merge request"]';
  const dialog = '.mr-merge-dialog[open]';
  const pending = `${header} button.mr-merge-action--pending`;
  const action = label => `${header} ::-p-aria([name="${label}"][role="button"])`;
  const control = (label, role = 'button') => `${dialog} ::-p-aria([name="${label}"][role="${role}"])`;
  const confirm = control('Слить изменения');
  const squash = control('Объединить коммиты (squash)', 'checkbox');
  const remove = control('Удалить исходную ветку', 'checkbox');
  const mergeMessage = control('Сообщение merge-коммита', 'textbox');
  const squashMessage = control('Сообщение squash-коммита', 'textbox');
  const waitClosed = () => page.waitForSelector(dialog, { hidden: true });
  const openMerge = async (iid, count) => {
    await page.goto(`${base}/repository/1/merge-requests/${iid}`, { waitUntil: 'domcontentloaded' });
    const tab = `.mr-overview-segments ::-p-aria([name="Коммиты ${count}"][role="button"])`;
    await page.locator(tab).wait();
    check(`the Commits tab shows ${count} without fetching the list or merge options for !${iid}`,
      !mock.optionReads.includes(String(iid)) && !mock.commitReads.some(([readIid]) => readIid === String(iid)) &&
      await page.$eval(tab, button => button.getAttribute('aria-pressed') === 'false'));
    if (iid === 175) {
      const indicator = `${header} button[title="Слияние заблокировано: не пройдены 2 проверки"][data-merge-tone="warning"] svg`;
      check('the trigger warns about failed checks before opening', Boolean(await page.waitForSelector(indicator)));
    }
    await page.locator(action('Смержить')).click();
    await page.waitForSelector(dialog);
  };
  const waitResult = async message => {
    await waitClosed();
    await page.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(element =>
      !element.closest('dialog') && element.textContent === text), { timeout: 5000 }, message);
  };
  const viewport = page.viewport();
  const screenshotTheme = value => page.emulateMediaFeatures([
    { name: 'prefers-color-scheme', value }, { name: 'prefers-reduced-motion', value: 'reduce' },
  ]);
  try {
    await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: screenshotDir ? 2 : 1 });
    await openMerge(175, 0);
    await page.waitForFunction(selector => {
      const checks = [...document.querySelectorAll(`${selector} li`)].map(row => row.textContent.trim());
      return checks.length === 2 &&
        checks[0] === 'В заголовке или описании должна быть ссылка на задачу Jira.' &&
        checks[1] === 'Нужно получить все обязательные апрувы.';
    }, { timeout: 5000 }, dialog);
    check('the dialog shows failed checks and excludes passed or pending checks', true);
    await page.waitForFunction(selector => !document.querySelector(`${selector} [role="status"]`)?.textContent.includes('Проверка слияния'),
      { timeout: 5000 }, dialog);
    check('blocked merges have no confirmation', !await page.$(confirm) && mock.inputs.length === 0);
    await page.keyboard.press('Escape');
    await waitClosed();
    check('Escape closes the dialog and restores focus to the merge trigger',
      await page.$eval(action('Смержить'), button => document.activeElement === button));

    const options = Promise.withResolvers();
    mock.holdOptions(options.promise);
    let initialHeight;
    try {
      await openMerge(173, 3);
      initialHeight = await page.$eval(dialog, element => element.offsetHeight);
    } finally {
      options.resolve();
      mock.holdOptions(undefined);
    }
    await page.locator(confirm).wait();
    check('the dialog opens before options arrive and keeps its height when fields appear',
      await page.$eval(dialog, element => element.offsetHeight) === initialHeight);
    await page.keyboard.press('Escape');
    await waitClosed();
    await page.locator(action('Смержить')).click();
    await page.locator(confirm).wait();
    check('a quick reopen reuses the prepared merge options',
      mock.optionReads.filter(iid => iid === '173').length === 1);
    const initialMessage = await page.$eval(mergeMessage, field => field.value);
    if (screenshotDir) {
      await screenshotTheme('light');
      await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
      await page.mouse.move(2, 2);
      await page.screenshot({ path: `${screenshotDir}/merge-desktop.png` });
      await screenshotTheme('dark');
      await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
      await page.screenshot({ path: `${screenshotDir}/merge-dark.png` });
      await screenshotTheme('light');
      await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
    }
    await page.setViewport({ width: 320, height: 568, deviceScaleFactor: screenshotDir ? 2 : 1 });
    check('on a short mobile viewport the long branches wrap, the body scrolls and the footer stays in view',
      await page.$eval(dialog, element => {
        const body = element.querySelector('.mr-merge-dialog__body');
        const header = element.querySelector('.mr-merge-dialog__header');
        const footer = element.querySelector('.mr-merge-dialog__footer');
        const bottom = footer.getBoundingClientRect().bottom;
        const top = header.getBoundingClientRect().top;
        const message = body.querySelector('textarea');
        const branches = [...body.querySelectorAll('.mr-merge-dialog__branch')];
        body.scrollTop = body.scrollHeight;
        const scrolled = body.scrollTop > 0;
        body.scrollTop = 0;
        return branches[1].getBoundingClientRect().top > branches[0].getBoundingClientRect().bottom &&
          branches.every(branch => branch.scrollWidth <= branch.clientWidth) &&
          body.scrollWidth <= body.clientWidth && message.clientHeight >= 100 &&
          top >= 0 && bottom <= innerHeight && scrolled && footer.getBoundingClientRect().bottom === bottom;
      }));
    if (screenshotDir) {
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
      await page.screenshot({ path: `${screenshotDir}/merge-mobile.png` });
    }
    await page.setViewport({ width: 1200, height: 800 });

    await page.locator(mergeMessage).fill('Temporary edit');
    await page.locator(control('Вернуть исходное')).click();
    check('reset restores the original editable GitLab message and focuses the editor',
      await page.$eval(mergeMessage, (field, initial) => field.value === initial && document.activeElement === field,
        initialMessage));
    await page.locator(squash).click();
    await page.locator(remove).click();
    await page.locator(squashMessage).fill('Squashed in GitHome');
    await page.locator(mergeMessage).fill('Merged from GitHome');
    await page.mouse.click(5, 5);
    check('clicking the backdrop does not discard an edited message',
      await page.$eval(mergeMessage, field => field.value === 'Merged from GitHome'));

    const openPages = (await browser.pages()).length;
    const rows = `${dialog} .mr-merge-commits__panel .mr-commit-row`;
    const waitForRows = count => page.waitForFunction((selector, total) =>
      document.querySelectorAll(selector).length === total, { timeout: 5000 }, rows, count);
    const commits = () => page.$$eval(`${rows} strong`, titles => titles.map(title => title.textContent));
    check('the exact count is available without loading commit data',
      !mock.commitReads.some(([iid]) => iid === '173') && !await page.$(rows));
    await page.locator(control('3 коммита')).click();
    await waitForRows(2);
    check('expanding squash settings and commits keeps the dialog height stable',
      await page.$eval(dialog, element => element.offsetHeight) === initialHeight);
    check('the count expands a paginated preview without switching tabs or touching the draft',
      await page.$eval(control('3 коммита'), button => button.getAttribute('aria-expanded') === 'true') &&
      new URL(page.url()).pathname.endsWith('/merge-requests/173') &&
      await page.$eval('.mr-overview-segments', segments => [...segments.querySelectorAll('button')]
        .some(button => button.textContent.includes('Коммиты') && button.textContent.includes('3') &&
          button.getAttribute('aria-pressed') === 'false')) &&
      await page.$eval(squash, input => input.checked) &&
      await page.$eval(remove, input => !input.checked) &&
      await page.$eval(squashMessage, field => field.value === 'Squashed in GitHome') &&
      await page.$eval(mergeMessage, field => field.value === 'Merged from GitHome') &&
      mock.inputs.length === 0 && (await browser.pages()).length === openPages &&
      (await commits()).join(', ') === 'Prepare merge fixture, Update merge fixture');
    await page.locator(control('Показать ещё')).click();
    await waitForRows(3);
    check('the commit preview can load the remaining commits', (await commits()).at(-1) === 'Finish merge fixture');
    await page.locator(control('3 коммита')).click();
    await page.waitForSelector(rows, { hidden: true });
    await page.locator(control('3 коммита')).click();
    await page.locator(control('Открыть вкладку «Коммиты»')).click();
    await waitClosed();
    await page.waitForSelector('.mr-overview-segments button[aria-pressed="true"]::-p-text(Коммиты)');
    check('full commit review still opens the interactive Commits tab',
      Boolean(await page.$('.mr-overview-content button.mr-commit-row')));
    await page.locator(action('Смержить')).click();
    await page.locator(confirm).wait();
    check('returning from full commit review restores edits for the same source revision',
      !await page.$(rows) &&
      await page.$eval(squash, input => input.checked) &&
      await page.$eval(remove, input => !input.checked) &&
      await page.$eval(squashMessage, field => field.value === 'Squashed in GitHome') &&
      await page.$eval(mergeMessage, field => field.value === 'Merged from GitHome'));

    mock.setMergeRejection('The merge-head is not at the anticipated SHA');
    await page.locator(confirm).click();
    await page.waitForFunction(selector => document.querySelector(`${selector} [role="alert"]`)
      ?.innerText.includes('anticipated SHA'), { timeout: 5000 }, dialog);
    check('a rejection stays next to the footer actions and preserves the draft',
      mock.state('173') === 'opened' &&
      await page.$eval(`${dialog} [role="alert"]`, alert => Boolean(alert.closest('.mr-merge-dialog__footer'))) &&
      await page.$eval(mergeMessage, field => field.value === 'Merged from GitHome'));
    mock.setMergeRejection('');
    await page.locator(control('Обновить')).click();
    await page.locator(confirm).wait();
    check('refreshing merge options for the same source revision keeps edits',
      await page.$eval(mergeMessage, field => field.value === 'Merged from GitHome'));
    mock.deferMergeCompletion(true);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    const lockedDetail = page.waitForResponse(async response =>
      new URL(response.url()).pathname.endsWith('/projects/1/merge_requests/173') &&
      response.ok() && (await response.json()).state === 'locked', { timeout: 5000 });
    await page.locator(confirm).click();
    await waitClosed();
    await lockedDetail;
    await page.waitForSelector(pending);
    check('a locked MR shows a disabled animated merge button and a merging status',
      mock.state('173') === 'locked' &&
      await page.$eval(`${header} [data-mr-state="merging"] [data-mr-status-label]`,
        label => label.textContent === 'Слияние выполняется…') &&
      await page.$eval(pending, button => {
        const style = getComputedStyle(button);
        const glow = getComputedStyle(button, '::before');
        const labels = button.querySelector('.mr-merge-action__labels');
        const icon = button.querySelector('.mr-merge-action__icon');
        return button.disabled && button.getAttribute('aria-label') === 'Мержим…' &&
          !button.title && style.animationName === 'mr-merge-action-flow' &&
          style.animationDuration === '0.5s' &&
          style.backgroundImage.includes('conic-gradient(') &&
          style.backgroundClip === 'padding-box, border-box' &&
          style.backgroundImage.endsWith(glow.backgroundImage) && glow.filter.startsWith('blur(') &&
          getComputedStyle(icon).animationName === 'mr-merge-action-icon-pulse' &&
          getComputedStyle(labels).animationName === 'mr-merge-action-bounce';
      }));
    if (screenshotDir) {
      const summary = await page.waitForSelector(header);
      await summary.screenshot({ path: `${screenshotDir}/merge-in-progress.png` });
    }
    const buttonWidth = await page.$eval(pending, button => button.offsetWidth);
    const activeLabel = `${pending} .mr-merge-action__labels > [data-current="true"]`;
    await page.waitForFunction(selector => {
      const label = document.querySelector(selector);
      return label && label.textContent !== 'Мержим…' && getComputedStyle(label).visibility === 'visible';
    }, { timeout: 5000 }, activeLabel);
    const firstVerb = await page.$eval(activeLabel, label => label.textContent);
    await page.waitForFunction((selector, previous) =>
      document.querySelector(selector)?.textContent !== previous, { timeout: 5000 }, activeLabel, firstVerb);
    check('merge labels show playful verbs without repeating or resizing the button',
      ['Колдуем…', 'Жонглируем…', 'Сращиваем…', 'Припаиваем…', 'Сшиваем…'].includes(firstVerb) &&
      await page.$eval(pending, button => button.offsetWidth) === buttonWidth);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.waitForFunction(selector => {
      const button = document.querySelector(selector);
      const labels = button?.querySelector('.mr-merge-action__labels');
      const icon = button?.querySelector('.mr-merge-action__icon');
      return button && labels && icon && getComputedStyle(button).animationName === 'none' &&
        getComputedStyle(icon).animationName === 'none' &&
        getComputedStyle(labels).animationName === 'none' &&
        [...labels.children].filter(label => getComputedStyle(label).visibility === 'visible')
          .map(label => label.textContent).join('') === 'Мержим…';
    }, { timeout: 5000 }, pending);
    check('reduced motion keeps the merging label static', true);
    await page.emulateMediaFeatures([]);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`${header} [data-mr-state="merging"]`);
    await page.waitForSelector(pending);
    check('reloading a locked MR preserves the merging status', true);
    mock.finishMerge('173');
    mock.deferMergeCompletion(false);
    await page.waitForFunction(() => [...document.querySelectorAll('header span')].some(el => el.textContent === 'Влит'), { timeout: 6000 });
    await waitClosed();
    check('merging updates the title accent and the active tab icon',
      await page.$eval(`${header} [data-mr-state="merged"]`, title => {
        const style = getComputedStyle(title);
        const activeIcon = document.querySelector('.workbench-tab-target[aria-current="page"] svg');
        return style.borderInlineStartWidth === '4px' && style.borderInlineStartColor === style.color &&
          activeIcon && getComputedStyle(activeIcon).color === style.color;
      }));
    const sent = mock.inputs.at(-1);
    check('merge sends the reviewed SHA and the selected branch, squash and message options',
      sent.iid === '173' && sent.projectPath === 'group/alpha' && sent.sha === 'reviewed-head' &&
      sent.squash === true && sent.shouldRemoveSourceBranch === false &&
      sent.squashCommitMessage === 'Squashed in GitHome' && sent.commitMessage === 'Merged from GitHome' &&
      !sent.strategy && (await browser.pages()).length === openPages);

    await openMerge(174, 1);
    await page.locator(control('1 коммит')).wait();
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Пайплайн должен завершиться успешно.'),
      { timeout: 5000 }, dialog);
    check('a locked squash setting is explained instead of looking like an editable checkbox',
      !await page.$(squash) && !await page.$(squashMessage) &&
      await page.$eval(`${dialog} .mr-merge-settings__badge`, badge =>
        badge.textContent === 'Включено' && badge.parentElement.parentElement.textContent.includes('Эта настройка задана в GitLab.')));
    await page.locator(control('Добавить в очередь слияния')).click();
    await waitResult('Запрос на слияние передан в GitLab.');
    check('the merge train and read-only squash options are respected',
      mock.inputs.at(-1).strategy === 'MERGE_TRAIN' && mock.inputs.at(-1).squash === true);
    await page.locator(action('Автослияние включено')).click();
    await page.locator(control('Отменить автослияние')).click();
    await waitResult('Автослияние отменено.');
    check('scheduled auto-merge can be cancelled in the dialog',
      mock.cancelInputs.length === 1 && mock.cancelInputs[0].method === 'POST' && await page.$(action('Смержить')) !== null);

    mock.setOptionRejection('GitLab options unavailable');
    await openMerge(176, 1);
    await page.locator(`${dialog} [role="alert"]`).wait();
    check('a load error explains the failure and offers retry without allowing confirmation',
      !await page.$(confirm) && await page.$eval(`${dialog} [role="alert"]`, element => element.textContent.includes('GitLab options unavailable')));
    mock.setOptionRejection('');
    await page.locator(control('Повторить')).click();
    await page.locator(confirm).wait();
    check('fast-forward and branch permissions hide unavailable controls',
      !await page.$(mergeMessage) && !await page.$(remove) &&
      await page.$eval(dialog, element => element.textContent.includes('Отдельный merge-коммит не создаётся.')));
    await page.locator(control('Отмена')).click();
    await waitClosed();
    check('Cancel does not request a merge', mock.inputs.length === 3);
  } finally {
    mock.deferMergeCompletion(false);
    mock.setMergeRejection('');
    mock.setOptionRejection('');
    await page.emulateMediaFeatures([]);
    if (viewport) await page.setViewport(viewport);
  }
}
