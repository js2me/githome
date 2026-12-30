import assert from 'node:assert/strict';

export async function checkDiscovery({ page, git, packs, discovery }) {
  const { saved, found, lookups } = discovery;
  const visible = (selector) => page.waitForSelector(selector, { visible: true });
  const click = (selector) => page.locator(selector).click();
  const picker = '.git-picker[open]';
  const choose = async () => {
    await click('[data-add-options]:enabled');
    await click('[data-find-copies]');
    await visible(picker + ' [data-discovery-confirm=verify]:enabled');
  };
  const rows = picker + ' [data-discovery-id]';
  const verify = async () => {
    await click(picker + ' [data-discovery-confirm=verify]');
    await visible(picker + ' [data-discovery-confirm=save]:enabled');
  };
  const register = () => click(picker + ' [data-discovery-confirm=save]');
  const close = () => page.waitForSelector(picker, { hidden: true });
  const before = packs();
  await choose();
  assert.equal((await page.$$(rows)).length, 7);
  assert.equal((await page.$$(rows + ' input:disabled')).length, 5);
  assert.equal((await page.$$(rows + ' input:checked')).length, 2);
  assert.equal(lookups.length, 0);
  await verify();
  assert.equal(lookups.length, 1);
  assert.equal((await saved()).length, 4);
  // A second checkout changed after inspection. Keep the successful first
  // registration, then rebuild the review from the new local state.
  git(found[1], 'switch', '-c', 'unrelated-change');
  await register();
  await visible(picker + ' [role=alert]');
  assert.equal((await page.$$(rows)).length, 1);
  assert.deepEqual(
    (await saved()).slice(4).map((e) => e.path),
    [found[0]],
  );
  await page.keyboard.press('Escape');
  await close();
  await choose();
  assert.equal((await page.$$(rows + ' input:checked')).length, 1);
  await verify();
  await register();
  await close();
  await page.waitForFunction(() => document.querySelectorAll('[data-git-row]').length === 6);
  const added = (await saved()).slice(4);
  assert.deepEqual(
    added.map((e) => e.path),
    found.slice(0, 2),
  );
  assert.ok(added.every((e) => e.projectId === 77 && e.connectionId === 'smoke'));
  assert.equal(lookups.length, 2);
  assert.equal(packs(), before);
  assert.equal(git(found[1], 'branch', '--show-current'), 'unrelated-change');
  console.log(
    'Verified real directory discovery, duplicate filtering, partial registration and stale checkout handling',
  );
}
