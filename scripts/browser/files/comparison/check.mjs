export async function checkComparison({ page, dialog, click, check }) {
  const copy = ' button[aria-label="копировать содержимое"]';
  const patch = ' button[aria-label="Копировать diff"]';
  check('An unavailable empty diff has no copy action',
    !await page.$(dialog + copy) && !await page.$(dialog + patch));
  await page.evaluate(() => {
    const from = '1'.repeat(40);
    const to = '2'.repeat(40);
    const base = '3'.repeat(40);
    const fetch = window.fetch;
    const writer = Object.getOwnPropertyDescriptor(navigator.clipboard, 'writeText');
    window.restoreComparison = () => {
      window.fetch = fetch;
      if (writer) Object.defineProperty(navigator.clipboard, 'writeText', writer);
      else delete navigator.clipboard.writeText;
    };
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: async text => { window.comparisonCopy = text; },
    });
    window.fetch = async (input, options) => {
      const url = new URL(input.url ?? input, location.href);
      const path = url.pathname.split('/repository/')[1];
      if (path === 'commits/compare-from') return Response.json({ id: from });
      if (path === 'commits/compare-to') return Response.json({ id: to });
      if (path === 'commits/patch-only') return Response.json({});
      if (path === 'merge_base' && url.searchParams.getAll('refs[]').join() === [from, to].join())
        return Response.json({ id: base });
      if (path === 'compare') {
        const change = { old_path: 'old.js', new_path: 'new.js', renamed_file: true,
          diff: '@@ -1 +1 @@\n-old\n+new\n' };
        if (url.searchParams.get('to') === 'patch-only')
          return Response.json({ commits: [], diffs: [change] });
        if (url.searchParams.get('from') === from && url.searchParams.get('to') === to)
          return Response.json({ commit: { id: to }, commits: [], diffs: [
            change,
            { old_path: 'gone.js', new_path: 'gone.js', deleted_file: true, diff: '@@ -1 +0,0 @@\n-old\n' },
            { old_path: 'old.png', new_path: 'new.png', renamed_file: true, diff: '' },
          ] });
      }
      if (path?.startsWith('files/') && path.endsWith('/raw')) {
        const ref = url.searchParams.get('ref');
        if (path === 'files/new.js/raw' && ref === to) return new Response('new\nwhole file\n');
        if (path === 'files/gone.js/raw' && ref === base) return new Response('merge base\n');
        if (path === 'files/gone.js/raw' && ref === from) return new Response('straight base\n');
        if (url.searchParams.get('lfs') === 'true' &&
            ((path === 'files/old.png/raw' && (ref === base || ref === from)) ||
             (path === 'files/new.png/raw' && ref === to))) {
          const canvas = document.createElement('canvas');
          canvas.width = ref === to ? 8 : 4;
          canvas.height = 3;
          return new Response(await new Promise(resolve => canvas.toBlob(resolve)));
        }
      }
      return fetch.call(window, input, options);
    };
  });
  const submit = () => click(dialog + ' button[type=submit]');
  const set = (name, value) => page.locator(dialog + ' input[name=' + name + ']').fill(value);
  const copied = async (selector, value) => {
    await page.evaluate(() => { window.comparisonCopy = null; });
    await click(dialog + selector);
    await page.waitForFunction(() => window.comparisonCopy !== null, { timeout: 5000 });
    return await page.evaluate(() => window.comparisonCopy) === value;
  };
  try {
    await set('from', 'compare-from');
    await set('to', 'patch-only');
    await submit();
    check('The diff-only button copies the exact patch when GitLab cannot resolve a revision',
      await copied(patch, '@@ -1 +1 @@\n-old\n+new\n') && !await page.$(dialog + copy));
    await set('to', 'compare-to');
    await submit();
    check('Comparison copies renamed files from the pinned head and deleted files from the merge base',
      await copied(' [data-nav-path="new.js"]' + copy, 'new\nwhole file\n') &&
      await copied(' [data-nav-path="gone.js"]' + copy, 'merge base\n'));
    const images = dialog + ' [data-nav-path="new.png"]';
    await page.$eval(images, node => node.scrollIntoView());
    await page.waitForFunction(selector =>
      [...document.querySelectorAll(selector + ' img')].map(img => img.naturalWidth).join() === '4,8',
    { timeout: 5000 }, images);
    check('Comparison renders both sides of a renamed image at their exact revisions', true);
    await click(dialog + ' input[name=straight]');
    await submit();
    check('Straight comparison uses the from revision for a deleted file',
      await copied(' [data-nav-path="gone.js"]' + copy, 'straight base\n'));
  } finally {
    await page.evaluate(() => window.restoreComparison());
  }
}
