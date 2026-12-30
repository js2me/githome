export async function checkBranchMergeRequest({ page, check }) {
  const toolbar = '.repository-files-toolbar';
  const branches = 'dialog.repository-remote[open]';
  const composer = 'dialog.mr-management[open]';
  const create = branches + ' .repository-branch-actions button::-p-text(Новый MR)';
  const click = (selector) => page.locator(selector).setTimeout(5000).click();
  const fill = (field, value) =>
    page
      .locator(composer + ' [name=' + field + ']')
      .setTimeout(5000)
      .fill(value);
  const close = async () => {
    await page.keyboard.press('Escape');
    await page.waitForSelector(composer, { hidden: true, timeout: 5000 });
  };

  await click(toolbar + ' summary::-p-text(Создать)');
  await click(toolbar + ' button::-p-text(Новый MR)');
  await page.waitForSelector(composer, { timeout: 5000 });
  check(
    'Files creation menu uses the currently selected branch without submitting',
    await page.$eval(
      composer + ' [name=source]',
      (input) => input.value === 'dev' && !input.readOnly && !window.requestWrites.length,
    ),
  );
  await close();

  await click(toolbar + ' button[aria-label="Управление ветками"]');
  await page.type(branches + ' input[type=search]', 'update-');
  await click(branches + ' button[aria-label="Действия · feature/update-navigation"]');
  await click(create);
  await page.waitForSelector(composer + ' [name=title]:focus', { timeout: 5000 });
  check(
    'A branch action opens an editable merge request with a suggested title and the project default target',
    await page.$eval(composer + ' form', (form) => {
      const fields = new FormData(form);
      return (
        fields.get('source') === 'feature/update-navigation' &&
        fields.get('target') === 'main' &&
        fields.get('title') === 'Update navigation'
      );
    }),
  );
  await close();
  check(
    'Cancelling the request restores the filtered branch list, focus and expanded actions without writes',
    await page.$eval(
      branches + ' input[type=search]',
      (input) =>
        input.value === 'update-' &&
        document.activeElement?.textContent.includes('Новый MR') &&
        !window.requestWrites.length,
    ),
  );
  await click(create);
  await fill('source', 'main');
  check(
    'Changing the suggested source refreshes the title and blocks identical branches',
    await page.$eval(
      composer + ' [name=title]',
      (input) => input.value === 'Main' && input.form.querySelector('button[type=submit]').disabled,
    ),
  );
  await fill('title', 'Reviewed navigation');
  await fill('source', 'feature/update-navigation');
  await click(composer + ' button[type=submit]');
  await page.waitForFunction(() => location.pathname.endsWith('/merge-requests/156'), {
    timeout: 5000,
  });
  check(
    'Explicit confirmation creates one MR from the chosen branch, keeps the manual title and opens its detail page',
    await page.evaluate(() => {
      const [write] = window.requestWrites;
      return (
        window.requestWrites.length === 1 &&
        write.source_branch === 'feature/update-navigation' &&
        write.target_branch === 'main' &&
        write.title === 'Reviewed navigation'
      );
    }),
  );
}
