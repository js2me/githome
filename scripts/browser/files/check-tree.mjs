export async function checkFilesTree({ page, base, check, filePath }) {
  const filesTreeViewport = page.viewport();
  try {
    await page.setViewport({ width: 1280, height: 620 });
    const tree = '.repository-files-tree';
    const list = tree + ' nav';
    const query = new URLSearchParams({ branch: 'sticky-tree', file: filePath });
    await page.goto(`${base}/repository/1/files?${query}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(tree + ' nav button::-p-text(file-39.ts)');
    await page.waitForSelector('main article code[data-source-line-code] span');
    const checkIndent = async layout => {
      await page.waitForSelector(list + ' button[aria-current="true"]', { visible: true });
      const offsets = await page.$$eval(list + ' button', (buttons, path) =>
        path.split('/').map(name => {
          const row = buttons.find(button => button.querySelector('span')?.textContent === name);
          return row && getComputedStyle(row).paddingInlineStart;
        }), filePath);
      check(`Files indents nested folders and the selected file on ${layout}`,
        offsets.every((value, depth) => value === `${8 + depth * 12}px`), offsets.join(', '));
    };
    await checkIndent('desktop');
    const fileHeader = '.repository-files-viewer article > header';
    const copyMenu = fileHeader + ' summary[aria-label="Копировать"]';
    const copyPathButton = fileHeader + ' button[aria-label="копировать путь"]';
    check('Files tree and viewer headers align and show labeled actions',
      await page.evaluate((tree, viewer) => {
        const left = document.querySelector(tree + ' > header').getBoundingClientRect();
        const header = document.querySelector(viewer);
        const right = header.getBoundingClientRect();
        return Math.abs(left.top - right.top) < 1 &&
          Math.abs(left.height - right.height) < 1 &&
          header.querySelector('button[aria-label="Найти в файле"]').textContent.trim() === 'Найти в файле' &&
          header.querySelector('button[aria-label="копировать путь"]').textContent.trim() === 'Копировать';
      }, tree, fileHeader));
    const findButton = fileHeader + ' button[aria-label="Найти в файле"]';
    const findInput = fileHeader + ' input[type="search"]';
    const linkButton = fileHeader + ' button[aria-label="Скопировать ссылку"]';
    check('Files Link button sits to the left of Find in file',
      await page.$eval(linkButton, button =>
        button.textContent.trim() === 'Ссылка' &&
        button.parentElement.nextElementSibling?.getAttribute('aria-label') === 'Найти в файле'));

    await page.click(findButton);
    await page.waitForFunction(input => document.activeElement === document.querySelector(input), {}, findInput);
    await page.type(findInput, 'platform.set');
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent === '1/2', {}, fileHeader + ' output');
    await page.keyboard.press('Escape');
    check('Files find opens from its labeled button and returns focus on Escape',
      !await page.$(findInput) && await page.$eval(findButton, button => document.activeElement === button));
    check('Files no longer has a separate repository search field',
      !await page.$('input[aria-label="Поиск файлов и содержимого"]'));
    for (const modifier of ['Control', 'Meta']) {
      await page.keyboard.down(modifier);
      await page.keyboard.press('f');
      await page.keyboard.up(modifier);
      await page.waitForFunction(input => document.activeElement === document.querySelector(input), {}, findInput);
      check(`Files ${modifier}+F focuses search in the current file`,
        await page.$eval(findInput, input => input === document.activeElement));
      await page.keyboard.press('Escape');
    }
    const openMenu = fileHeader + ' details[open] > ul';
    await page.hover(copyPathButton);
    await page.waitForSelector(openMenu, { visible: true });
    const triggerBounds = await page.$eval(copyPathButton, el => ({
      x: el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2,
      y: el.getBoundingClientRect().bottom - 1,
    }));
    const menuTop = await page.$eval(openMenu, el => el.getBoundingClientRect().top);
    await page.mouse.move(triggerBounds.x, triggerBounds.y);
    await page.mouse.move(triggerBounds.x, menuTop + 4, { steps: 6 });
    check('Files copy menu stays open across the trigger gap', Boolean(await page.$(openMenu)));
    await page.mouse.move(1, 1);
    await page.waitForSelector(openMenu, { hidden: true });
    check('Files copy menu opens on hover and closes when the pointer leaves', true);
    await page.focus(copyMenu);
    await page.keyboard.press('Enter');
    await page.waitForSelector(openMenu, { visible: true });
    await page.keyboard.press('Escape');
    check('Files copy menu closes on Escape and restores focus',
      await page.$eval(copyMenu, summary =>
        document.activeElement === summary && !summary.parentElement.open));
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: async (text) => { window.copiedFilePath = text; },
      });
    });
    await page.click(linkButton);
    await page.waitForFunction(() => typeof window.copiedFilePath === 'string');
    check('Files Link button copies the file URL',
      await page.evaluate(() => window.copiedFilePath) === `https://gitlab.mock/group/alpha/-/blob/sticky-tree/${filePath}`);
    check('Copy feedback appears under Link, not under the Copy menu',
      await page.$eval(linkButton, button => {
        const feedback = button.parentElement.querySelector('[role="status"]');
        const buttonBounds = button.getBoundingClientRect();
        const feedbackBounds = feedback.getBoundingClientRect();
        return feedback.textContent === 'Скопировано' &&
          Math.abs(feedbackBounds.left - buttonBounds.left) < 1 &&
          feedbackBounds.top >= buttonBounds.bottom &&
          !button.closest('header').querySelector('[data-select-popup][role="status"]').textContent;
      }));
    await page.evaluate(() => { delete window.copiedFilePath; });
    await page.click(copyPathButton);
    await page.waitForFunction(() => typeof window.copiedFilePath === 'string');
    check('Files primary Copy button copies the path and closes the menu',
      await page.evaluate(() => window.copiedFilePath) === filePath && !await page.$(openMenu));
    await page.evaluate(() => { delete window.copiedFilePath; });
    await page.click(copyMenu);
    check('Files copy menu no longer includes a link action',
      await page.$$eval(openMenu + ' button', buttons =>
        buttons.every(button => !button.textContent.toLowerCase().includes('ссылк')) &&
        buttons.every(button => button.textContent.toLowerCase().includes('копировать')) &&
        buttons.length === 3));
    await page.click(fileHeader + ' details button::-p-text(копировать путь)');
    await page.waitForFunction(() => typeof window.copiedFilePath === 'string');
    check('Files copy menu copies the full path',
      await page.evaluate(() => window.copiedFilePath) === filePath);

    await page.click(fileHeader + ' button[aria-label="Действия с файлом"]');
    check('File history lives in the separate file menu, which hides writes on a read-only ref',
      await page.$$eval('.repository-file-menu button', buttons =>
        buttons.some(button => button.textContent.includes('История файла')) &&
        buttons.every(button => !button.textContent.includes('Удалить файл'))));
    await page.keyboard.press('Escape');
    const measureTree = () => page.$eval(tree, panel => {
      const bounds = panel.getBoundingClientRect();
      const nav = panel.querySelector('nav');
      return {
        top: bounds.top,
        bottom: bounds.bottom,
        height: bounds.height,
        fits: bounds.bottom <= innerHeight - 15,
        scrollable: nav.scrollHeight > nav.clientHeight,
        page: scrollY,
      };
    });
    const initial = await measureTree();
    await page.evaluate(() => window.scrollTo({ top: 600, behavior: 'instant' }));
    await page.waitForFunction((treeSelector, fileHeaderSelector) => {
      const panel = document.querySelector(treeSelector);
      const bounds = panel.getBoundingClientRect();
      const tabs = document.querySelector('.workbench-header').getBoundingClientRect();
      const file = document.querySelector(fileHeaderSelector).getBoundingClientRect();
      return Math.abs(bounds.top - tabs.bottom) < 1 &&
        Math.abs(file.top - tabs.bottom) < 1 &&
        Math.abs(bounds.bottom - (innerHeight - 16)) < 2;
    }, { timeout: 5000 }, tree, fileHeader);
    const stuck = await measureTree();
    await page.hover(list);
    await page.mouse.wheel({ deltaY: 240 });
    await page.waitForFunction(selector => document.querySelector(selector).scrollTop > 0, {}, list);
    check('Files tree and file header dock flush below the tabs, with independent tree scrolling',
      initial.fits && initial.scrollable && initial.top > stuck.top &&
      stuck.fits && stuck.height > initial.height && (await measureTree()).page === stuck.page);
    await page.setViewport({ width: 1280, height: 470 });
    await page.waitForFunction(selector =>
      Math.abs(document.querySelector(selector).getBoundingClientRect().bottom - (innerHeight - 16)) < 2,
    { timeout: 5000 }, tree);
    check('Files tree height updates when the window shrinks', (await measureTree()).height < stuck.height);
    await page.setViewport({ width: 390, height: 640 });
    const backToFiles = 'main button[aria-label="К списку файлов"]';
    await page.waitForSelector(backToFiles, { visible: true });
    check('Files mobile viewer uses the full width and hides the browser', await page.$eval(tree, panel =>
      !panel.getClientRects().length &&
      document.querySelector('main article').clientWidth > innerWidth - 18 &&
      document.documentElement.scrollWidth <= innerWidth));
    await page.setViewport({ width: 320, height: 640 });
    await page.click(copyMenu);
    check('Files copy menu fits a narrow viewport',
      await page.$eval(fileHeader + ' details > ul', menu => {
        const { left, right, width } = menu.getBoundingClientRect();
        return width > 0 && left >= 0 && right <= innerWidth;
      }));
    await page.keyboard.press('Escape');
    await page.setViewport({ width: 390, height: 640 });
    await page.click(backToFiles);
    await page.waitForSelector(tree, { visible: true });
    await page.waitForFunction((selector) =>
      document.activeElement === document.querySelector(selector), {}, tree + ' button[aria-current="true"]');
    const folder = list + ' button::-p-text(packages)';
    await page.click(folder);
    await page.waitForSelector(list + ' button[aria-current="true"]', { hidden: true });
    await page.click(folder);
    await checkIndent('mobile after reopening a folder');
    const tailFile = tree + ' nav button::-p-text(file-39.ts)';
    await page.$eval(tailFile, (match) => window.scrollBy({
      top: match.getBoundingClientRect().top - innerHeight / 2,
      behavior: 'instant',
    }));
    await page.waitForFunction(() => scrollY > 0);
    const browsingY = await page.evaluate(() => scrollY);
    check('Files mobile tree uses page scrolling', browsingY > 0 &&
      await page.$eval(list, nav => getComputedStyle(nav).overflowY === 'visible'));
    await page.locator(tailFile).click();
    await page.waitForFunction((selector) => scrollY === 0 && document.activeElement === document.querySelector(selector), {}, backToFiles);
    await page.click(backToFiles);
    await page.waitForFunction((top) => Math.abs(scrollY - top) <= 1, {}, browsingY);
    check('Files mobile return preserves tree scroll and selected file', await page.$eval(
      tree + ' button[aria-current="true"]', button => button.textContent.trim() === 'file-39.ts'));
  } catch (error) {
    check('Files tree sticky viewport sizing', false, String(error));
  } finally {
    await page.setViewport(filesTreeViewport);
  }
}
