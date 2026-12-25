const sha = index => index.toString(16).padStart(8, '0').padEnd(40, '0');

export function commitPage(url) {
  if (!url.pathname.endsWith('/projects/1/repository/commits') ||
      url.searchParams.get('ref_name') !== 'commit-pages') return;
  const page = Number(url.searchParams.get('page') ?? 1);
  const commits = Array.from({ length: page === 1 ? 30 : 1 }, (_, offset) => {
    const index = (page - 1) * 30 + offset + 1;
    return {
      id: sha(index),
      short_id: sha(index).slice(0, 8),
      title: `Revision #${index}`,
      author_name: 'Alice Smith',
      committed_date: '2026-07-01T00:00:00Z',
    };
  });
  return {
    status: 200,
    contentType: 'application/json',
    headers: { 'X-Next-Page': page === 1 ? '2' : '' },
    body: JSON.stringify(commits),
  };
}

export async function checkFilesCommits({ page, base, check }) {
  await page.goto(`${base}/repository/1/files?branch=commit-pages`, { waitUntil: 'domcontentloaded' });
  const trigger = 'button[aria-haspopup="listbox"]::-p-text(Коммит)';
  const list = '[role="listbox"]:has(button[role="option"])';
  const last = list + ' button[role="option"]::-p-text(Revision #31)';
  await page.locator(trigger).setTimeout(5000).click();
  await page.waitForSelector(list, { visible: true, timeout: 5000 });
  await page.$eval(list, el => { el.scrollTop = el.scrollHeight; });
  await page.waitForSelector(last, { timeout: 5000 });
  check('Files loads another page of commits without resetting the virtual list',
    await page.$eval(list, el => el.scrollTop > 0 && el.querySelectorAll('[role="option"]').length < 31));
  // The next page is mounted in overscan, just below the visible list.
  await page.$eval(list, el => { el.scrollTop = el.scrollHeight; });
  await page.locator(last).setTimeout(5000).click();
  await page.waitForFunction(id => new URLSearchParams(location.search).get('commit') === id, { timeout: 5000 }, sha(31));
  check('Files selects the commit from the loaded page and closes the picker',
    await page.$eval(trigger, el => el.closest('button').getAttribute('aria-expanded') === 'false'));
}
