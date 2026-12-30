import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withLocalCopies } from './fixture.mjs';
import { checkDiscovery } from './discovery.mjs';

await withLocalCopies(
  async ({ page, git, previous, desired, diverged, copies, packs, discovery }) => {
    const active = '[data-git-row="clean-alpha"]';
    const visible = (selector) => page.waitForSelector(selector, { visible: true });
    const click = (selector) => page.locator(selector).click();
    const idle = () => visible('.git-source button:enabled');
    const confirm = () => click('.git-modal[open] footer button:last-child');
    await click('[data-open-git]');
    await visible(active + ' [data-state=clean]');
    await idle();
    assert.equal((await page.$$('[data-git-row]')).length, 4);
    await visible('[data-git-row="dirty"] [data-state=changes]');
    assert.equal(await page.$('[data-git-pull]'), null);
    await click('[data-git-fetch]');
    await visible('[data-git-pull]:enabled');
    await visible('[data-git-row="diverged"] [data-state=diverged]');
    assert.equal((await page.$$('[data-state=ready]')).length, 2);
    assert.ok(packs() >= 4);
    assert.deepEqual(
      copies.map((p) => git(p, 'rev-parse', 'origin/main')),
      copies.map(() => desired),
    );
    console.log('Electron IPC scanned 4 repositories and fetched via local TLS');
    await click(active + ' [data-git-detail]');
    await page.waitForFunction(() =>
      document.querySelector('#git-inspector')?.innerText.includes('New server changes'),
    );
    const inspectPatch = async (expects, notExpected) => {
      await visible('[data-local-compare][open] [data-compare-path="file.txt"]');
      await page.waitForFunction(
        (expected) =>
          document.querySelector('[data-local-compare] .git-diff')?.textContent.includes(expected),
        {},
        expects,
      );
      if (notExpected)
        assert.equal(
          await page.$eval(
            '[data-local-compare] .git-diff',
            (node, text) => node.innerText.includes(text),
            notExpected,
          ),
          false,
        );
    };
    await click('[data-git-compare=upstream]');
    await inspectPatch('updated', 'my unsaved work');
    await click('[data-compare-commits]');
    await click('[data-compare-commit="' + desired + '"]');
    await inspectPatch('updated', 'my unsaved work');
    await click('[data-compare-all]');
    await inspectPatch('updated');
    await click('[data-compare-reverse]');
    await visible('[data-compare-empty]');
    await click('input[data-compare-straight]');
    await inspectPatch('updated');
    const escapeModal = async () => {
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('[data-local-compare]'));
      await visible('#git-inspector[open] [data-git-compare]:focus');
    };
    await escapeModal();
    await page.keyboard.press('Escape');
    await page.waitForSelector('#git-inspector[open]', { hidden: true });
    await click('[data-git-row="dirty"] [data-git-detail]');
    await page.waitForFunction(
      () => document.querySelector('#git-detail-title')?.innerText === 'dirty',
    );
    await click('[data-git-compare=upstream]');
    await inspectPatch('updated', 'my unsaved work');
    await escapeModal();
    await page.keyboard.press('Escape');
    await page.waitForSelector('#git-inspector[open]', { hidden: true });
    console.log(
      'Verified cached Git diff, historical commit, reversing and straight comparison over Electron IPC',
    );
    await click('[data-git-pull]');
    await visible('.git-modal[open] li');
    assert.equal((await page.$$('.git-modal[open] li')).length, 2);
    await confirm();
    await page.waitForFunction(() => document.body.innerText.includes('Updated 2 of 2'));
    assert.deepEqual(
      copies.map((p) => git(p, 'rev-parse', 'HEAD')),
      [desired, desired, previous, diverged],
    );
    assert.equal(await readFile(join(copies[2], 'file.txt'), 'utf8'), 'my unsaved work\n');
    assert.equal(await readFile(join(copies[0], 'file.txt'), 'utf8'), 'updated\n');
    console.log('Real fast-forward updated 2 clean copies, skipped dirty and diverged ones');
    await click('[data-git-cleanup]');
    await visible('[data-cleanup-search]:focus');
    assert.equal((await page.$$('[data-cleanup-item]')).length, 4);
    await page.type('[data-cleanup-search]', 'topic/batch');
    await click('[data-cleanup-all]');
    await click('[data-cleanup-preview]');
    await visible('[data-cleanup-confirm]');
    assert.equal((await page.$$('[data-cleanup-item]')).length, 2);
    await page.keyboard.press('Escape');
    await visible('[data-cleanup-search]:focus');
    assert.deepEqual(
      copies.map((p) => git(p, 'rev-parse', 'topic/batch')),
      copies.map(() => previous),
    );
    await click('[data-cleanup-preview]');
    await click('[data-cleanup-confirm]');
    await visible('[data-cleanup-done]');
    assert.deepEqual(
      copies.map((p) => git(p, 'branch', '--list', 'topic/batch')),
      ['', '', 'topic/batch', 'topic/batch'],
    );
    assert.deepEqual(
      copies.map((p) => git(p, 'rev-parse', 'merged/local')),
      copies.map(() => previous),
    );
    assert.deepEqual(
      copies.map((p) => git(p, 'rev-parse', 'HEAD')),
      [desired, desired, previous, diverged],
    );
    assert.equal(await readFile(join(copies[2], 'file.txt'), 'utf8'), 'my unsaved work\n');
    await click('[data-cleanup-done]');
    await visible('[data-git-cleanup]:focus');
    console.log(
      'Verified real batch cleanup and cancel, only selected branches removed from two synchronized repositories',
    );
    await click(active + ' .git-branch-link');
    await click('[data-git-compare=branch]');
    await visible('[data-compare-empty]');
    await click('[data-compare-reverse]');
    await inspectPatch('updated');
    await escapeModal();
    const del = 'button[aria-label="Delete merged local branch · merged/local"]';
    await click(del);
    await visible('.git-modal[open]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.git-modal[open]', { hidden: true });
    assert.equal(git(copies[0], 'rev-parse', 'merged/local'), previous);
    await click(del);
    await confirm();
    await page.waitForSelector(del, { hidden: true });
    await idle();
    assert.equal(git(copies[0], 'branch', '--list', 'merged/local'), '');
    assert.equal(git(copies[1], 'rev-parse', 'merged/local'), previous);
    await click('.git-branch-tools button');
    await page.type('.git-new input', 'test/preview');
    await click('.git-new button[type=submit]');
    await page.waitForFunction(
      () =>
        document.querySelector('.git-branch[data-current=true] code')?.textContent ===
        'test/preview',
    );
    assert.equal(git(copies[0], 'branch', '--show-current'), 'test/preview');
    const main = await page.waitForFunction(() =>
      [...document.querySelectorAll('.git-branch')]
        .find((b) => b.querySelector('code')?.textContent === 'main')
        ?.querySelector('button:not([data-git-compare])'),
    );
    await main.asElement().click();
    await confirm();
    await page.waitForFunction(
      () => document.querySelector('.git-branch[data-current=true] code')?.textContent === 'main',
    );
    assert.equal(git(copies[0], 'branch', '--show-current'), 'main');

    console.log('Verified merged branch removal, cancellation, creation and switching on disk');
    await idle();
    await page.keyboard.press('Escape');
    await page.waitForSelector('#git-inspector[open]', { hidden: true });
    await checkDiscovery({ page, git, packs, discovery });
  },
);
