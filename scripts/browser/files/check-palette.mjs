export async function checkRepositoryPalette({ page, base, check, filePath }) {
  const viewport = page.viewport();
  const dialog = 'dialog.command-palette[open]';
  const input = dialog + ' input[role="combobox"]';
  const open = async () => {
    await page.keyboard.down('Control');
    await page.keyboard.press('k');
    await page.keyboard.up('Control');
    await page.waitForSelector(input, { visible: true, timeout: 5000 });
  };
  const files = dialog + ' [role="radio"]::-p-text(Файлы)';
  const content = dialog + ' [role="radio"]::-p-text(Содержимое)';
  try {
    await page.setViewport({ width: 1280, height: 800 });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('header .workbench-command');
    await open();
    check('Global search hides file scopes outside a repository',
      !await page.$(files) && !await page.$(content));
    await page.keyboard.press('Escape');

    await page.goto(base + '/repository/1', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('header .workbench-command');
    await open();
    await page.type(input, 'summary');
    await page.waitForSelector(dialog + ' [id="palette-group-common.files"]', { timeout: 5000 });
    check('Global All scope includes matching filenames',
      await page.$eval(dialog + ' [id="palette-group-common.files"] + [role="option"]',
        option => option.textContent.includes('summary.tsx')));
    await page.click(files);
    await page.waitForSelector(dialog + ' [role="option"]::-p-text(summary.tsx)', { timeout: 5000 });
    await page.keyboard.press('Enter');
    const source = 'main article code[data-source-line-code]';
    await page.waitForSelector(source, { timeout: 8000 });
    check('Repository Files scope opens the matching file',
      new URL(page.url()).searchParams.get('file') === filePath);

    const branch = 'draft/vk-one-shell';
    const link = `https://gitlab.mock/group/alpha/-/blob/${branch}/${filePath}`;
    const openLinkedFile = async () => {
      await open();
      await page.type(input, link);
      const response = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.pathname.endsWith(`/repository/files/${encodeURIComponent(filePath)}/raw`) &&
          url.searchParams.get('ref') === branch;
      }, { timeout: 5000 });
      await page.keyboard.press('Enter');
      return response;
    };
    await openLinkedFile();
    await page.waitForSelector(source);
    const refreshed = await openLinkedFile();
    check('Reopening the same GitLab branch link fetches the file again',
      refreshed.ok() && !refreshed.fromCache());

    const mrPath = '/repository/1/merge-requests/157';
    await page.goto(base + mrPath, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('header .workbench-command');
    await open();
    await page.waitForSelector(files, { visible: true });
    await page.type(input, 'platform.set');
    const result = dialog + ' [role="option"]::-p-text(platform.set(1);)';
    await page.waitForSelector(result, { timeout: 6000 });
    check('Global All scope includes content matches from the current MR',
      await page.$eval(dialog + ' [role="radio"][aria-checked="true"]', tab => tab.textContent.trim() === 'Все'));
    await page.click(content);
    await page.waitForSelector(result, { timeout: 6000 });
    await page.click(result);
    await page.waitForFunction(() => document.querySelector('main article output')?.textContent === '2/2', { timeout: 8000 });
    const url = new URL(page.url());
    check('MR Contents scope opens the file and highlights the result line',
      url.searchParams.get('file') === filePath &&
      await page.$eval('main article input[type="search"]', input => input.value) === 'platform.set');
    check('Search from an MR preserves navigation back to that MR', url.searchParams.get('fromMr') === '157');
    check('Search query stays out of the file URL', !url.href.includes('platform.set'));
  } catch (error) {
    check('Repository and MR global search', false, String(error));
  } finally {
    await page.setViewport(viewport);
  }
}
