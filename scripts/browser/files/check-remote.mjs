export async function checkRemoteFiles({ page, check }) {
  const viewport = page.viewport();
  await page.setViewport({ width: 1280, height: 800 });
  const toolbar = '.repository-files-toolbar';
  const dialog = '.repository-files dialog[open]';
  const click = selector => page.locator(selector).setTimeout(5000).click();
  await page.evaluate(() => {
    const send = window.fetch;
    window.remoteWrites = [];
    window.fetch = async (input, options) => {
      const url = new URL(input.url ?? input, location.href);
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
  await click(toolbar + ' button::-p-text(Управление ветками)');
  await page.waitForSelector(dialog + ' button::-p-text(main)', { timeout: 5000 });
  check('Remote branch manager excludes deletion of the default protected branch',
    !await page.$(dialog + ' button::-p-text(Удалить удалённую ветку)'));
  await click(dialog + ' button::-p-text(Новая ветка)');
  await page.type(dialog + ' [name=branch]', 'feature/test');
  check('New branch starts from the displayed revision',
    await page.$eval(dialog + ' [name=ref]', input => input.value === 'main'));
  await page.keyboard.press('Escape');
  await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
  await click(toolbar + ' summary::-p-text(Создать)');
  await click(toolbar + ' button::-p-text(Новый файл)');
  await page.locator(dialog + ' [name=path]').fill('docs/sample.txt');
  await page.type(dialog + ' [name=content]', 'hello');
  await page.type(dialog + ' [name=message]', 'add sample');
  await click(dialog + ' button[type=submit]');
  await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
  check('New file commits to the selected branch and opens its path',
    await page.evaluate(() => {
      const [write] = window.remoteWrites;
      const [action] = write.actions;
      return write.branch === 'main' && write.commit_message === 'add sample' &&
        action.action === 'create' && action.file_path === 'docs/sample.txt' &&
        action.content === 'hello' && new URLSearchParams(location.search).get('file') === action.file_path;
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
  await click(dialog + ' button::-p-text(Выбрать ещё файлы)');
  await click(toolbar + ' summary::-p-text(Создать)');
  await click(toolbar + ' button::-p-text(Новый файл)');
  await page.locator(dialog + ' [name=path]').fill('docs/another.txt');
  await page.type(dialog + ' [name=content]', 'more');
  await click(dialog + ' button[name=stage]');
  await click(dialog + ' button[type=submit]');
  await page.waitForSelector(dialog + ' [role=alert]', { timeout: 5000 });
  check('Failed commit keeps the queue and message intact',
    await page.$$eval(dialog + ' li', rows => rows.length === 3) &&
    await page.$eval(dialog + ' [name=message]', input => input.value === 'three files'));
  await click(dialog + ' button[type=submit]');
  await page.waitForSelector(dialog, { hidden: true, timeout: 5000 });
  check('Retry submits only the chosen files in one atomic commit',
    await page.evaluate(() => {
      const [, first, retry] = window.remoteWrites;
      return JSON.stringify(first) === JSON.stringify(retry) &&
        retry.actions.map(item => item.file_path).join() === 'docs/a.txt,docs/c.txt,docs/another.txt' &&
        retry.actions[0].encoding === 'base64' && retry.actions[2].content === 'more';
    }));
  await click(toolbar + ' button::-p-text(Управление ветками)');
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
  await page.setViewport(viewport);
}
