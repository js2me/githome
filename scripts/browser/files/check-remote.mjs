import { checkBranchMergeRequest } from './check-branch-mr.mjs';
import { checkComparison } from './comparison/check.mjs';

export async function checkRemoteFiles({ page, check }) {
  const viewport = page.viewport();
  await page.setViewport({ width: 1280, height: 800 });
  const toolbar = '.repository-files-toolbar';
  const dialog = '.repository-files dialog[open]';
  const manage = toolbar + ' button[aria-label="Управление ветками"]';
  const branch = dialog + ' .repository-branch';
  const filter = dialog + ' input[type=search]';
  const click = selector => page.locator(selector).setTimeout(5000).click();
  const promptsBeforeUnload = () => page.evaluate(() =>
    !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  await page.evaluate(() => {
    const send = window.fetch;
    window.remoteWrites = [];
    window.mergedDeletes = [];
    window.requestWrites = [];
    window.fetch = async (input, options) => {
      const url = new URL(input.url ?? input, location.href);
      const merged = { name: 'merged', merged: true, protected: false, default: false, commit: { id: 'b'.repeat(40) } };
      if (url.pathname.endsWith('/projects/1') && options?.cache === 'no-store') {
        const result = await send.call(window, input, options);
        return Response.json({ ...await result.json(), permissions: { project_access: { access_level: 30 } } });
      }
      if (/\/repository\/files\/[^/]+$/.test(url.pathname)) {
        return Response.json({ content: btoa('file content'), last_commit_id: 'last' });
      }
      if (url.pathname.endsWith('/repository/compare')) {
        window.compared = Object.fromEntries(url.searchParams);
        const flag = window.compared.to;
        if (flag === 'collapsed' || flag === 'too_large')
          return Response.json({
            commits: [], compare_timeout: false, diffs: [
              { new_path: 'test.js', old_path: 'test.js', diff: '', [flag]: true },
            ],
          });
        return Response.json({ commits: [], diffs: [] });
      }
      if (url.pathname.endsWith('/repository/branches') && (!options?.method || options.method === 'GET')) {
        if (window.failBranchRead) return new Response('branches unavailable', { status: 403 });
        return Response.json([
          { name: 'main', protected: true, default: true, commit: { id: 'a'.repeat(40) } },
          { name: 'dev', commit: { id: 'before', committed_date: '2026-01-01' } },
          ...(!window.mergedDeletes.length ? [merged] : []),
          { name: 'feature/dev', commit: { committed_date: '2026-05-01' } },
          { name: 'feature/update-navigation' },
          { name: 'feature/' + 'app-'.repeat(30) + 'test', protected: false },
        ]);
      }
      if (url.pathname.endsWith('/repository/branches/dev')) {
        if (options?.method === 'DELETE') window.removedDev = true;
        return Response.json({ name: 'dev', commit: { id: 'after' } });
      }
      if (url.pathname.endsWith('/repository/branches/merged')) {
        if (options?.method !== 'DELETE') return Response.json(merged);
        window.mergedDeletes.push(merged.name);
        return new Response(null, { status: 204 });
      }
      if (url.pathname.endsWith('/projects/1/merge_requests') && options?.method === 'POST') {
        const request = JSON.parse(options.body);
        window.requestWrites.push(request);
        return Response.json({ ...request, project_id: 1, iid: 156 });
      }
      if (url.pathname.endsWith('/repository/commits') && options?.method === 'POST') {
        window.remoteWrites.push(JSON.parse(options.body));
        if (window.remoteWrites.length === 2) return new Response('changed on server', { status: 409 });
        return Response.json({ id: 'created' });
      }
      if (url.pathname.endsWith('/repository/branches') && options?.method === 'POST') {
        const data = JSON.parse(options.body);
        window.remoteWrites.push(data);
        return Response.json({ name: data.branch });
      }
      return send.call(window, input, options);
    };
  });
  await click(toolbar + ' .repository-branch-trigger');
  const search = '[role=dialog] input[role=combobox]';
  await page.type(search, 'Mai');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  check('Branch picker filters and selects by keyboard, restoring trigger focus',
    await page.$eval(toolbar + ' .repository-branch-trigger', button =>
      button.getAttribute('aria-expanded') === 'false' && document.activeElement === button &&
      button.textContent.trim() === 'main'));
  await click(manage);
  await page.waitForSelector(branch + ' button::-p-text(main)', { timeout: 5000 });
  await click(branch + ' button[aria-label="Действия · main"]');
  check('Remote branch manager excludes deletion of the default protected branch',
    Boolean(await page.$(dialog + ' .repository-branch-actions')) &&
      !await page.$(dialog + ' button::-p-text(Удалить ветку)'));
  await page.type(filter, 'feature/app-');
  await page.waitForSelector(branch + ' button::-p-text(feature/)', { timeout: 5000 });
  await page.setViewport({ width: 320, height: 640 });
  await click(branch + ' button[aria-expanded]');
  check('Long branch names and their actions fit a narrow viewport',
    await page.$eval(dialog, el => el.scrollWidth === el.clientWidth &&
      el.querySelector('.repository-branches-list').scrollWidth === el.querySelector('.repository-branches-list').clientWidth &&
      el.querySelector('input[type=search]').clientWidth > 210));
  await click(dialog + ' .repository-branch-actions button::-p-text(Удалить ветку)');
  check('Delete dialog identifies the target branch instead of the checked-out branch',
    await page.$eval(dialog + ' header', node => node.textContent.includes('feature/app-') && !node.textContent.includes('main')));
  check('Deleting a branch requires its exact name',
    await page.$eval(dialog + ' button[type=submit]', button => button.disabled));
  await click(dialog + ' button::-p-text(Отмена)');
  check('Returning from branch deletion keeps the filter, expanded row and no writes',
    await page.$eval(filter, input => input.value === 'feature/app-' && !window.remoteWrites.length) &&
    Boolean(await page.$(dialog + ' .repository-branch-actions')));
  await page.setViewport({ width: 1280, height: 800 });
  await click(branch + ' .repository-branch-compare');
  await click(dialog + ' button[aria-label="Поменять ревизии местами"]');
  await click(dialog + ' button[type=submit]');
  await page.waitForSelector(dialog + ' p::-p-text(Нет изменений)', { timeout: 5000 });
  await page.type(dialog + ' input[name=to]', '-changed');
  check('Swapping revisions reverses the comparison and editing a ref clears stale results',
    await page.evaluate(() => window.compared.from.startsWith('feature/') && window.compared.to === 'main') &&
    !await page.$(dialog + ' p::-p-text(Нет изменений)'));
  for (const flag of ['collapsed', 'too_large']) {
    await page.locator(dialog + ' input[name=to]').fill(flag);
    await click(dialog + ' button[type=submit]');
    await page.waitForSelector(dialog + ' [role=alert]::-p-text(неполный результат)', { timeout: 5000 });
    check('Branch comparison flags ' + flag + ' without a timeout',
      !await page.$(dialog + ' p::-p-text(Нет изменений)'));
  }
  await checkComparison({ page, dialog, click, check });
  await click(dialog + ' button[aria-label="Ветки"]');
  await click(dialog + ' button::-p-text(Новая ветка)');
  await page.type(dialog + ' [name=branch]', 'main');
  check('The new branch field rejects an existing name before sending',
    await page.$eval(dialog + ' [name=branch]', input => !input.checkValidity() && !window.remoteWrites.length));
  await page.locator(dialog + ' [name=branch]').fill('feature/test');
  check('New branch starts from the displayed revision',
    await page.$eval(dialog + ' [name=ref]', input => input.value === 'main'));
  await page.keyboard.press('Escape');
  await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
  await click(toolbar + ' summary::-p-text(Создать)');
  await click(toolbar + ' button::-p-text(Новый файл)');
  await page.locator(dialog + ' [name=path]').fill('docs/sample.txt ');
  await page.type(dialog + ' [name=content]', 'hello');
  await click(dialog + ' .repository-source-editor button::-p-text(Изменения)');
  check('New file preview displays added lines before committing',
    await page.$eval(dialog + ' .repository-source-preview', preview => preview.textContent.includes('+hello')));
  await page.keyboard.press('Escape');
  await click(dialog + ' button::-p-text(Продолжить работу)');
  await click(dialog + ' .repository-source-editor button::-p-text(Содержимое)');
  check('Escape offers to keep an unsaved draft and preserves the editor content',
    await page.$eval(dialog + ' [name=content]', field => field.value === 'hello') &&
    await page.evaluate(() => !window.remoteWrites.length));
  await page.keyboard.press('Escape');
  await page.waitForSelector(dialog + ' .repository-discard', { visible: true, timeout: 5000 });
  await page.keyboard.press('Escape');
  check('Cancelling discard restores focus to the text editor',
    await page.$eval(dialog + ' [name=content]', field => field === document.activeElement));
  await page.$eval(dialog, node => node.close());
  await page.waitForSelector(dialog + ' .repository-discard', { visible: true, timeout: 5000 });
  await click(dialog + ' button::-p-text(Продолжить работу)');
  check('Direct native dialog dismissal preserves an unsaved draft',
    await page.$eval(dialog + ' [name=content]', field => field.value === 'hello'));
  const draftUrl = page.url();
  await page.evaluate(() => history.back());
  await page.waitForSelector(dialog + ' .repository-discard', { visible: true, timeout: 5000 });
  await click(dialog + ' button::-p-text(Продолжить работу)');
  check('Back and reload protect a draft without changing its URL, exact filename or content',
    await promptsBeforeUnload() && page.url() === draftUrl &&
    await page.$eval(dialog + ' [name=content]', field =>
      field.value === 'hello' && field.form.querySelector('[name=path]').value === 'docs/sample.txt '));
  await page.type(dialog + ' [name=message]', 'add sample');
  await click(dialog + ' button[type=submit]');
  await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
  check('New file commits and opens the exact path including trailing spaces, releasing the unload prompt',
    !await promptsBeforeUnload() && await page.evaluate(() => {
      const [write] = window.remoteWrites;
      const [action] = write.actions;
      return write.branch === 'main' && write.commit_message === 'add sample' &&
        action.action === 'create' && action.file_path === 'docs/sample.txt ' &&
        action.content === 'hello' && new URLSearchParams(location.search).get('file') === action.file_path &&
        document.querySelector('.repository-file-header').textContent.includes('"sample.txt "');
    }));
  await click(toolbar + ' summary::-p-text(Создать)');
  await click(toolbar + ' button::-p-text(Загрузить файл)');
  await page.$eval(dialog + ' input[type=file]', input => {
    const data = new DataTransfer();
    for (const name of ['a.txt', 'b.txt', 'c.txt']) data.items.add(new File([name], name));
    input.files = data.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await click(dialog + ' button[name=stage]');
  await page.waitForSelector(dialog + ' li:nth-child(3)', { timeout: 5000 });
  await click(dialog + ' li:nth-child(2) button');
  await page.type(dialog + ' [name=message]', 'three files');
  await click(dialog + ' [name=destination][value=new]');
  await page.type(dialog + ' [name=branch]', 'feature/draft');
  await click(dialog + ' [name=openRequest]');
  await click(dialog + ' button::-p-text(Выбрать ещё файлы)');
  await click(toolbar + ' summary::-p-text(Создать)');
  await click(toolbar + ' button::-p-text(Новый файл)');
  await page.locator(dialog + ' [name=path]').fill('docs/another.txt');
  await page.type(dialog + ' [name=content]', 'more');
  await click(dialog + ' button[name=stage]');
  check('Staging another file retains the selected new branch',
    await page.$eval(dialog + ' [name=branch]', field => field.value === 'feature/draft' &&
      field.form.querySelector('[name=destination][value=new]').checked));
  await click(dialog + ' li:last-child button[name=unstage]');
  check('Removing the only copy of typed text requires confirmation',
    await page.$eval(dialog + ' footer [role=alert]', node => node.textContent.includes('docs/another.txt')));
  await page.keyboard.press('Escape');
  await editStagedText({ page, check, click, dialog });
  await click(dialog + ' button::-p-text(Выбрать ещё файлы)');
  const filesTab = await page.$eval('.workbench-tab-target[aria-current=page]', node => node.title);
  await checkStagedTab({ page, check, filesTab, click });
  await click('.workbench-tab-home');
  await page.waitForSelector('.workbench-tab-home[aria-current=page]', { timeout: 5000 });
  check('Staged files still prompt before unload on a different workspace tab', await promptsBeforeUnload());
  await click('.workbench-tab-target[title=' + JSON.stringify(filesTab) + ']');
  await click(toolbar + ' .repository-open-queue');
  check('Staged files, commit message and target survive switching workspace tabs',
    await page.$$eval(dialog + ' li', rows => rows.length === 3 && rows[2].textContent.includes('corrected')) &&
    await page.$eval(dialog + ' [name=branch]', field => field.value === 'feature/draft' &&
      field.form.querySelector('[name=message]').value === 'three files' &&
      field.form.querySelector('[name=openRequest]').checked));
  await click(dialog + ' [name=destination][value=current]');
  await click(dialog + ' button[type=submit]');
  await page.waitForSelector(dialog + ' [role=alert]', { timeout: 5000 });
  check('Failed commit keeps the queue and message intact',
    await page.$$eval(dialog + ' li', rows => rows.length === 3) &&
    await page.$eval(dialog + ' [name=message]', input => input.value === 'three files'));
  await click(dialog + ' button[type=submit]');
  await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
  check('A successful commit removes the queue indicator and close warning',
    !await page.$('.workbench-tab-target [data-workbench-queued]') && !await promptsBeforeUnload());
  check('Retry submits only the chosen files in one atomic commit',
    !await promptsBeforeUnload() && await page.evaluate(() => {
      const [, first, retry] = window.remoteWrites;
      return JSON.stringify(first) === JSON.stringify(retry) &&
        retry.actions.map(item => item.file_path).join() === 'docs/a.txt,docs/c.txt,docs/another.txt' &&
        retry.actions[0].encoding === 'base64' && retry.actions[2].content === 'corrected' &&
        !document.querySelector('dialog.mr-management[open]') && !window.requestWrites.length;
    }));
  await click(toolbar + ' summary::-p-text(Создать)');
  await click(toolbar + ' button::-p-text(Новый файл)');
  await page.type(dialog + ' [name=message]', 'discarded message');
  await click(dialog + ' [name=destination][value=new]');
  await page.type(dialog + ' [name=branch]', 'discarded-branch');
  await page.keyboard.press('Escape');
  await click(dialog + ' .repository-discard .gh-btn-danger');
  await click(toolbar + ' summary::-p-text(Создать)');
  await click(toolbar + ' button::-p-text(Новый файл)');
  check('Discarding an immediate edit does not leak the previous target or message into the next edit',
    await page.$eval(dialog + ' form', node => {
      const data = new FormData(node);
      return !data.get('message') && data.get('branch') === 'main';
    }));
  await page.keyboard.press('Escape');
  await click('.repository-file-header button.repository-edit-file');
  await page.waitForSelector(dialog + ' [name=content]:focus', { timeout: 5000 });
  check('The editor receives focus when the file snapshot arrives',
    await page.$eval(dialog + ' [name=content]', field => field.value === 'file content'));
  await page.keyboard.press('Escape');
  await click('.repository-file-header button[aria-label="Действия с файлом"]');
  await click('.repository-file-menu button::-p-text(Заменить файл)');
  await page.waitForSelector(dialog + ' input[type=file]', { timeout: 5000 });
  await page.$eval(dialog + ' input[type=file]', input => {
    const data = new DataTransfer();
    data.items.add(new File(['one'], 'a.txt'));
    input.files = data.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    data.items.add(new File(['two'], 'b.txt'));
    input.closest('label').dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: data }));
  });
  check('An invalid multi-file replacement drop clears the previous file and blocks submission',
    await page.$eval(dialog + ' input[type=file]', input => !input.files.length &&
      input.form.querySelector('button[name=stage]').disabled && input.form.querySelector('button[type=submit]').disabled));
  await page.keyboard.press('Escape');
  await click(dialog + ' .repository-discard .gh-btn-danger');
  await click(manage);
  await click(dialog + ' button::-p-text(Новая ветка)');
  await page.type(dialog + ' [name=branch]', 'feature/test');
  await click(dialog + ' button[type=submit]');
  await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
  check('Creating a branch switches to it and preserves the selected file',
    await page.evaluate(() => {
      const params = new URLSearchParams(location.search);
      return window.remoteWrites.at(-1)?.ref === 'main' &&
        params.get('file') === 'docs/another.txt' && params.get('branch') === 'feature/test';
    }));
  await click(manage);
  await page.type(filter, 'dev');
  await page.keyboard.press('Enter');
  check('Enter prefers the exact branch name to a more recent substring',
    await page.$eval(toolbar + ' .repository-branch-trigger', node => node.textContent.trim() === 'dev'));
  await click(manage);
  await click(branch + ' button[aria-label="Действия · dev"]');
  await click(dialog + ' .repository-branch-actions button::-p-text(Удалить ветку)');
  await page.type(dialog + ' [name=confirm]', 'dev');
  await click(dialog + ' button[type=submit]');
  await page.waitForSelector(dialog + ' [role=alert]', { timeout: 5000 });
  check('A new branch head invalidates the confirmation before DELETE',
    await page.evaluate(() => !window.removedDev));
  await click(dialog + ' button::-p-text(Отмена)');
  await click(dialog + ' .repository-branches-foot button.gh-btn-danger');
  await page.waitForSelector(dialog + ' [data-merged-review] li', { visible: true, timeout: 5000 });
  check('Cleanup shows all merged candidates including those hidden by search',
    await page.$$eval(dialog + ' [data-merged-review] li', rows =>
      rows.length === 1 && rows[0].textContent.includes('merged') && rows[0].textContent.includes('bbbbbbbb')));
  const project = await page.$eval(dialog + ' header p span', node => node.textContent);
  await page.type(dialog + ' [name=confirm]', project);
  await click(dialog + ' button[type=submit]');
  await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
  check('Cleanup deletes only the reviewed merged branch after a fresh check',
    await page.evaluate(() => window.mergedDeletes.join() === 'merged'));
  await page.evaluate(() => { window.failBranchRead = true; });
  await click(manage);
  await page.waitForSelector(dialog + ' [role=alert]', { timeout: 15000 });
  await click(branch + ' button[aria-label="Действия · dev"]');
  check('Stale branch data disables deletion after a refresh failure',
    await page.$eval(dialog + ' .repository-branch-actions button.gh-btn-danger', node => node.disabled));
  await page.keyboard.press('Escape');
  await click(toolbar + ' .repository-branch-trigger');
  await page.waitForSelector(search, { visible: true, timeout: 5000 });
  await page.keyboard.press('Tab');
  check('The branch picker retry action is reachable from its search field with Tab',
    await page.evaluate(() => document.activeElement?.textContent.includes('Повторить') &&
      document.activeElement?.tagName === 'BUTTON'));
  await page.evaluate(() => { window.failBranchRead = false; });
  await page.keyboard.press('Enter');
  await page.waitForSelector('[role=dialog] button::-p-text(Повторить)', { hidden: true, timeout: 5000 });
  await page.keyboard.press('Escape');
  await checkBranchMergeRequest({ page, check });
  await page.setViewport(viewport);
}

async function editStagedText({ page, check, click, dialog }) {
  const edit = dialog + ' button[name=editStaged]';
  const editor = 'dialog.repository-remote[open][data-mode=editStaged]';
  const text = editor + ' textarea[name=content]';
  const original = page.viewport();
  await page.setViewport({ width: 320, height: 640 });
  check('Only text actions in the commit queue can be edited', (await page.$$(edit)).length === 1);
  await click(edit);
  await page.locator(text).fill('not saved');
  await page.keyboard.press('Escape');
  await click(editor + ' .repository-discard .gh-btn-danger');
  await click(edit);
  check('Discarding a staged edit returns to the queue and preserves the original text',
    await page.$eval(text, field => field.value === 'more'));
  await page.locator(text).fill('corrected');
  await click(editor + ' .repository-source-editor button::-p-text(Изменения)');
  check('Staged editor previews the correction at 320px without changing the previous text',
    await page.$eval(editor, node => node.scrollWidth <= node.clientWidth &&
      node.querySelector('.repository-source-preview [data-change="-"]')?.textContent === '-more' &&
      node.querySelector('.repository-source-preview [data-change="+"]')?.textContent === '+corrected'));
  await click(editor + ' [type=submit]');
  await page.waitForSelector(edit, { timeout: 5000 });
  check('Editing the queue retains metadata and only changes local text',
    await page.$eval(dialog, node => node.scrollWidth <= node.clientWidth &&
      node.querySelector('[name=message]').value === 'three files' &&
      node.querySelector('[name=branch]').value === 'feature/draft' &&
      node.querySelector('[name=openRequest]').checked &&
      node.querySelector('li:last-child pre').textContent === 'corrected' &&
      window.remoteWrites.length === 1 && !window.requestWrites.length));
  await page.setViewport(original);
}

async function checkStagedTab({ page, check, filesTab, click }) {
  const tab = '.workbench-tab-target[title=' + JSON.stringify(filesTab) + ']';
  const badge = tab + ' [data-workbench-queued="3"]';
  const prompt = 'dialog.workbench-discard-queue';
  const wait = selector => page.waitForSelector(selector, { visible: true, timeout: 5000 });
  const closed = () => page.waitForFunction(selector => !document.querySelector(selector), { timeout: 5000 }, prompt);
  const cancel = async () => {
    await page.keyboard.press('Escape');
    await closed();
  };
  const stagedUrl = page.url();
  await wait(badge);
  await click(tab + ' + .workbench-tab-close');
  await wait(prompt);
  check('Closing Files identifies the repository, source, target and operation count',
    await page.$eval(prompt, node =>
      node.textContent.includes('group/alpha') && node.textContent.includes('main → feature/draft') &&
      node.textContent.includes('3 операции в очереди') && node.querySelector('.gh-btn-danger') !== document.activeElement));
  await click(prompt + ' footer button:not(.gh-btn-danger)');
  await closed();
  await page.keyboard.down('Control');
  await page.keyboard.press('F4');
  await page.keyboard.up('Control');
  await wait(prompt);
  await cancel();
  await click('.workbench-picker-button');
  const row = '[data-workbench-row]:has([data-workbench-queued="3"])';
  await wait(row);
  await click(row + ' > button:not([data-workbench-option])');
  await wait(prompt);
  await cancel();
  check('Cancelling the close button, Ctrl+F4 and the workspace picker keeps Files active',
    page.url() === stagedUrl && Boolean(await page.$(badge)));
  await click('.workbench-sections button[title="Пайплайны"]');
  const pipeline = '.workbench-tab-target[aria-current=page][title*="Пайплайны"]';
  await wait(pipeline);
  const pipelineUrl = page.url();
  await page.click(pipeline, { button: 'right' });
  await click('.workbench-tab-menu button::-p-text(Закрыть другие вкладки)');
  await wait(prompt);
  await cancel();
  check('Close other tabs leaves the active tab and the background commit queue intact on cancel',
    page.url() === pipelineUrl && Boolean(await page.$(badge)) && Boolean(await page.$(pipeline)));
  await click(tab);
  await wait(tab + '[aria-current=page]');
}
