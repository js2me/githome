import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';
import { body, createFixture, discussionPath, filePath, host, iid, lineChange, mrApiPath, oldFilePath, projectId, systemActivity, systemTimeline } from './fixture.mjs';

const diffRow = '[data-discussion-diff-line]';
const selectedRow = `${diffRow}[data-selected="true"]`;
const lineAvatar = '.mr-discussion-diff-gutter button';
const lineTooltip = '.git-diff-thread-tooltip';
const fileLabel = '.mr-discussion-diff-path';
const hintSelector = '[data-diff-thread-version-hint]';
const systemEvent = '.mr-discussion-system-event';
const eventStack = '[data-discussion-event-stack]';
const replyForm = '.mr-discussion-reply-form';
const replyArea = `${replyForm} textarea[placeholder="Write a reply…"]`;
const replySubmit = `${replyForm} button[type="submit"]`;
const exactButton = (label) => `::-p-aria([name=${JSON.stringify(label)}][role="button"])`;
const clickButton = async (item, label) => {
  const button = await item.waitForSelector(exactButton(label), { visible: true });
  await button.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await button.click();
};

export async function checkDiscussion({ browser, base, check }) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const fixture = createFixture();
  const errors = [];
  let step = 'open the merge request';
  try {
    page.setDefaultTimeout(8_000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 500) errors.push(`${response.status()} ${response.url()}`);
    });
    await page.setViewport({ width: 1280, height: 800 });
    await mockProxy(page, `*/git-proxy/${host}/*`, fixture.handle);
    await page.evaluateOnNewDocument(host => {
      localStorage.setItem('githome.language', 'en');
      localStorage.setItem('githome:gitlab-review-sync', JSON.stringify([['discussion', `https://${host}`, null]]));
      localStorage.setItem('githome:connections', JSON.stringify({
        items: [{ id: 'discussion', provider: 'gitlab', gitToken: 'mock-token', gitlabUrl: `https://${host}` }],
        activeId: 'discussion',
      }));
    }, host);
    const notePayload = () => JSON.parse(fixture.reviewNote.body.split('\n')[3]);
    const waitForNoteWrite = (method) => page.waitForResponse(res =>
      new URL(res.url()).pathname.includes(`${mrApiPath}/notes`) && res.request().method() === method);
    const openNote = waitForNoteWrite('POST');
    await page.goto(`${base}/repository/${projectId}/merge-requests/${iid}`, { waitUntil: 'domcontentloaded' });
    const unread = '.mr-overview-segments .mr-segment-unread';
    const openDiscussion = () => page.locator('.mr-overview-segments button::-p-text(Discussion)').click();
    const waitForFirstUnresolvedThread = () => page.waitForFunction(() => {
      const thread = document.querySelector('.mr-overview-content [data-mr-discussion-id="92"]');
      const headerBottom = document.querySelector('.workbench-header').getBoundingClientRect().bottom;
      const top = thread?.getBoundingClientRect().top;
      return top >= headerBottom && top <= headerBottom + 16;
    });
    const pipelines = '[data-request-pipelines]';
    await page.waitForSelector(pipelines);
    await page.waitForSelector(unread, { visible: true });
    await openNote;
    assert.match(notePayload().o, /^\d{4}-\d\d-\d\dT.+Z$/);
    assert.equal(notePayload().s, undefined, 'opening the MR does not read the discussion');

    step = 'keep review, labels and pipelines above the description and discussion on mobile';
    await page.setViewport({ width: 390, height: 844 });
    await page.waitForFunction(() => document.querySelector('.mr-overview-content')?.textContent.includes('Review session changes'));
    const mobileOrder = () => page.evaluate((pipelineSelector) => {
      const blocks = [
        '.mr-context-review',
        '.mr-context-details > section:has(h3)',
        pipelineSelector,
        '.mr-overview-segments',
        '.mr-overview-content',
      ].map(selector => document.querySelector(selector)?.getBoundingClientRect());
      return blocks.every((rect, index) =>
        rect?.height > 0 && (index === 0 || blocks[index - 1]?.bottom <= rect.top));
    }, pipelines);
    assert.ok(await mobileOrder());
    const markRead = waitForNoteWrite('PUT');
    await openDiscussion();
    await page.waitForSelector('.mr-overview-content .mr-discussion-thread');
    await waitForFirstUnresolvedThread();
    await page.waitForSelector(unread, { hidden: true });
    await markRead;
    assert.ok(notePayload().s);
    assert.ok(await mobileOrder());
    check('Mobile MR shows review, labels and pipelines before the description and discussion', true);

    step = 'keep metadata in the desktop sidebar';
    await page.setViewport({ width: 1280, height: 800 });
    assert.ok(await page.$eval(pipelines, section =>
      section.getBoundingClientRect().left >= document.querySelector('.mr-overview-body').getBoundingClientRect().right));

    const inspect = (text, selector) => page.waitForFunction((text, selector) => {
      const item = [...document.querySelectorAll('.mr-discussion-thread')]
        .find(item => [...item.querySelectorAll('p')].some(p => p.textContent === text));
      if (item?.querySelector(selector)) return item;
    }, {}, text, selector).then(handle => handle.asElement());

    step = 'show context and the selected lines for a current multiline review';
    const current = await inspect(body.current, selectedRow);
    step = 'pin the desktop sidebar below the workbench header while discussion scrolls';
    await page.evaluate(() => window.scrollTo({
      top: document.querySelector('.workbench-breadcrumbs')?.getBoundingClientRect().height ?? 0,
      behavior: 'instant',
    }));
    const sidebarTop = await page.$eval('.mr-context-panel', panel => panel.getBoundingClientRect().top);
    await page.evaluate(() => window.scrollBy({ top: 180, behavior: 'instant' }));
    await page.waitForFunction(top => {
      const panel = document.querySelector('.mr-context-panel').getBoundingClientRect();
      const header = document.querySelector('.workbench-header').getBoundingClientRect();
      return window.scrollY >= 170 && Math.abs(panel.top - top) <= 1 &&
        Math.abs(panel.top - header.bottom) <= 1;
    }, {}, sidebarTop);

    step = 'keep the whole sidebar reachable in a short desktop window';
    await page.setViewport({ width: 1280, height: 240 });
    assert.ok(await page.$eval('.mr-context-panel', panel => {
      const fits = panel.getBoundingClientRect().bottom <= innerHeight + 1;
      panel.scrollTop = panel.scrollHeight;
      const pipelines = panel.querySelector('[data-request-pipelines]').getBoundingClientRect();
      return fits && panel.scrollTop > 0 && pipelines.bottom <= panel.getBoundingClientRect().bottom;
    }));
    await page.$eval('.mr-context-panel', panel => { panel.scrollTop = 0; });
    await page.setViewport({ width: 1280, height: 800 });
    await page.evaluate(() => window.scrollTo(0, 0));

    const getReplyArea = () => current.waitForSelector(replyArea, { visible: true });
    const waitForEmptyReply = () => page.waitForFunction((item, input, submit) =>
      item.querySelector(input)?.value === '' && item.querySelector(submit)?.disabled === true,
    {}, current, replyArea, replySubmit);
    const sendReply = async () => {
      const button = await current.waitForSelector(`${replySubmit}:enabled`, { visible: true });
      await button.click();
    };
    step = 'show an empty reply form with a disabled send button right away';
    await getReplyArea();
    await current.waitForSelector(replySubmit, { visible: true });
    await waitForEmptyReply();
    assert.ok(await page.evaluate(selector => !document.activeElement?.matches(selector), replyArea));

    step = 'show context and the selected lines for a current multiline review';
    const snippet = item => item.$$eval(selectedRow, rows => rows.map(row => ({
      numbers: [...row.querySelectorAll('.mr-discussion-diff-number')].map(cell => cell.textContent),
      code: row.querySelector('code')?.textContent,
    })));
    assert.ok((await current.$eval(fileLabel, label => label.textContent)).includes(filePath));
    const currentRows = await snippet(current);
    assert.deepEqual(currentRows.map(row => row.numbers), [['', '201'], ['', '202']]);
    assert.match(currentRows[0].code, /useCurrentSession/);
    assert.match(currentRows[1].code, /clearSessionOnSignOut/);
    assert.match(await current.$eval(diffRow, row => row.textContent), /current context/);
    assert.equal(await current.$$eval(lineAvatar, buttons => buttons.length), 1);
    assert.ok(await current.$(`${selectedRow} ${lineAvatar}`));

    step = 'keep diff row backgrounds under the code during horizontal scrolling';
    await page.setViewport({ width: 390, height: 844 });
    const diffBackground = await current.$eval('.mr-discussion-diff-scroll', (scroll, rowSelector) => {
      scroll.scrollLeft = scroll.scrollWidth;
      const rightEdge = scroll.getBoundingClientRect().left + scroll.clientWidth;
      const result = {
        scrolled: scroll.scrollLeft > 0,
        rowsFillViewport: [...scroll.querySelectorAll(rowSelector)]
          .every(row => row.getBoundingClientRect().right >= rightEdge - 1),
      };
      scroll.scrollLeft = 0;
      return result;
    }, diffRow);
    assert.deepEqual(diffBackground, { scrolled: true, rowsFillViewport: true });
    await page.setViewport({ width: 1280, height: 800 });

    const wholeFile = await inspect(body.file, diffRow);
    assert.equal(await wholeFile.$(selectedRow), null);
    assert.equal(await wholeFile.$(lineAvatar), null);
    // A file-level comment previews the first ten lines of the first hunk.
    assert.deepEqual(await wholeFile.$$eval(diffRow, rows => rows.map(row => row.querySelector('code')?.textContent)),
      Array.from({ length: 10 }, (_, index) => `// extra setup ${index + 1}`));

    step = 'use the original diff and old-side line numbers on historical threads';
    const historical = await inspect(body.historical, selectedRow);
    const renamedPath = await historical.$eval(fileLabel, label => label.textContent);
    assert.ok(renamedPath.includes(oldFilePath) && renamedPath.includes(filePath));
    assert.match(await historical.evaluate(item => item.textContent), /Older diff version/);
    assert.doesNotMatch(await historical.evaluate(item => item.textContent), /useCurrentSession/);
    const historicalRows = await snippet(historical);
    assert.deepEqual(historicalRows, [{ numbers: ['18', ''], code: 'skipLegacySessionChecks();' }]);
    await historical.waitForSelector(hintSelector);

    step = 'show a compact preview for a previously resolved thread';
    const previewToggle = '.mr-discussion-preview-toggle[aria-expanded="false"]';
    const secondHistorical = (await page.waitForFunction((toggle, row) =>
      [...document.querySelectorAll('.mr-discussion-thread')]
        .find(item => item.querySelector(toggle) && item.querySelector(row)),
    {}, previewToggle, selectedRow)).asElement();
    assert.match(await secondHistorical.evaluate(item => item.innerText), /Thread resolved/);
    assert.ok(await secondHistorical.evaluate((item, text) => !item.innerText.includes(text), body.secondHistorical));
    assert.equal(await secondHistorical.$(replyArea), null);
    const [contextRow] = await snippet(secondHistorical);
    assert.deepEqual(contextRow.numbers, ['19', '27']);
    assert.match(contextRow.code, /auditHistoricalSession/);
    assert.equal(fixture.historyReads.length, 1, 'threads on the same historical version share one diff fetch');
    step = 'preview a resolved thread from the line avatar on hover and keyboard focus';
    const avatar = await secondHistorical.waitForSelector(`${selectedRow} ${lineAvatar}[aria-expanded="false"]`, { visible: true });
    await page.waitForFunction(button => button.querySelector('img')?.naturalWidth > 0, {}, avatar);
    await avatar.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const layout = await avatar.evaluate(button => {
      const gutter = button.closest('.mr-discussion-diff-gutter');
      const row = gutter.parentElement;
      const number = row.querySelector('.mr-discussion-diff-number');
      const marker = number.getBoundingClientRect();
      const avatar = button.getBoundingClientRect();
      const image = button.querySelector('img').getBoundingClientRect();
      const center = rect => rect.top + rect.height / 2;
      return {
        roundButton: Math.abs(avatar.width - avatar.height) <= 1,
        roundImage: Math.abs(image.width - image.height) <= 1,
        besideStripe: marker.left - avatar.right >= 0 && marker.left - avatar.right <= 4,
        centeredOnLine: Math.abs(center(marker) - center(avatar)) <= 1,
        stripeVisible: getComputedStyle(number).boxShadow.includes('inset'),
        lineTinted: getComputedStyle(row).backgroundImage.startsWith('linear-gradient'),
      };
    });
    assert.ok(Object.values(layout).every(Boolean), JSON.stringify(layout));
    await avatar.hover();
    const tooltip = await page.waitForSelector(lineTooltip, { visible: true });
    assert.match(await tooltip.evaluate(node => node.textContent), /Keep the audit log on this path/);
    assert.ok(await tooltip.$eval('strong', node => node.textContent.length > 0));
    await page.mouse.move(0, 0);
    await page.waitForSelector(lineTooltip, { hidden: true });
    await avatar.focus();
    await page.waitForSelector(lineTooltip, { visible: true });
    await page.keyboard.press('Enter');
    await secondHistorical.waitForSelector(`${lineAvatar}[aria-expanded="true"]`, { visible: true });
    await secondHistorical.waitForSelector(replyArea, { visible: true });
    assert.ok(await secondHistorical.evaluate((item, text) => item.innerText.includes(text), body.secondHistorical));

    step = 'preserve unavailable and general notes';
    const unavailable = await inspect(body.unavailable, fileLabel);
    assert.ok((await unavailable.$eval(fileLabel, label => label.textContent)).includes(filePath));
    await page.waitForFunction(item => item.textContent.includes('Diff context is unavailable for this thread.'), {}, unavailable);
    assert.equal(await unavailable.$(selectedRow), null);
    const general = await inspect(body.general, 'p');
    assert.equal(await general.$(fileLabel), null);

    step = 'group identical neighboring system events, without hiding other activity';
    await page.waitForSelector(`${systemEvent} .mr-discussion-event-body a`);
    const stacks = await page.$$(eventStack);
    assert.equal(stacks.length, 2);
    const grouping = await page.$$eval('.mr-discussion-timeline > li', (entries, stackSelector, eventSelector, comment) =>
      entries.flatMap(entry => {
        const stack = entry.querySelector(stackSelector);
        if (stack) return ['stack'];
        const event = entry.querySelector(eventSelector);
        if (event) return [event.querySelector('.mr-discussion-event-body')?.textContent.trim()];
        return entry.textContent.includes(comment) ? ['comment'] : [];
      }), eventStack, systemEvent, body.between);
    assert.deepEqual(grouping, [
      'stack', `mentioned in ${systemActivity.linkText}`, systemActivity.description, 'comment', 'stack',
    ]);
    for (const [index, stack] of stacks.entries()) {
      const count = index === 0 ? 3 : 2;
      assert.equal(await stack.evaluate(node => node.open), false);
      const summary = await stack.$('summary');
      assert.ok(summary);
      const label = await summary.evaluate(node => node.textContent);
      assert.ok(label.includes(systemActivity.description), label);
      assert.equal(await summary.$eval('.mr-discussion-stack-count', counter => counter.textContent.trim()), `×${count}`);
      assert.equal(await stack.$$eval(systemEvent, rows =>
        rows.filter(row => !row.closest('summary') && row.getClientRects().length > 0).length), 0);
      await summary.focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction((stack, selector, count, text) => {
        const rows = [...stack.querySelectorAll(selector)].filter(row => !row.closest('summary'));
        return stack.open && rows.length === count && rows.every(row =>
          row.querySelector('.mr-discussion-event-body')?.textContent.trim() === text);
      }, {}, stack, systemEvent, count, systemActivity.description);
    }

    step = 'render short system events as a compact one-line timeline';
    const readEvents = () => page.$$eval(systemEvent, (events, stackSelector) => {
      const stacks = [...document.querySelectorAll(stackSelector)];
      return events.filter(event => !event.closest('summary')).map(event => {
        const author = event.querySelector('.mr-discussion-event-author');
        const body = event.querySelector('.mr-discussion-event-body');
        const time = event.querySelector('time');
        const link = body.querySelector('a');
        const range = document.createRange();
        const centers = [author, body, time].flatMap(element => {
          range.selectNodeContents(element);
          return [...range.getClientRects()].filter(rect => rect.width > 0)
            .map(rect => rect.top + rect.height / 2);
        });
        const { top, bottom, height, right } = event.getBoundingClientRect();
        return {
          author: author.textContent.trim(), body: body.textContent.trim(), date: time.getAttribute('datetime'),
          link: link ? { text: link.textContent, href: link.href } : null,
          text: event.innerText, top, bottom, height, right,
          stack: stacks.indexOf(event.closest(stackSelector)),
          linesAligned: centers.length >= 3 && Math.max(...centers) - Math.min(...centers) <= 4,
        };
      });
    }, eventStack);
    const events = await readEvents();
    const expected = systemTimeline.filter(item => item.system);
    assert.deepEqual(events.map(({ body }) => body), expected.map(item => item.renderedBody));
    assert.deepEqual(events.map(({ date }) => date), expected.map(item => item.date));
    assert.deepEqual(events.map(({ stack }) => stack), [0, 0, 0, -1, -1, 1, 1]);
    assert.equal(events[3].link?.href, systemActivity.href);
    for (const [index, event] of events.entries()) {
      assert.equal(event.author, expected[index].author.name);
      assert.ok(!event.text.includes(`@${expected[index].author.username}`));
      assert.ok(event.linesAligned && event.height > 0 && event.height <= 42, JSON.stringify(event));
      if (index > 0 && event.stack >= 0 && event.stack === events[index - 1].stack) {
        const gap = event.top - events[index - 1].bottom;
        assert.ok(gap >= -1 && gap <= 12, `system event gap: ${gap}px`);
      }
    }

    step = 'keep the file card inside the mobile viewport';
    await page.setViewport({ width: 360, height: 800 });
    await page.waitForFunction(item => {
      const end = item.getBoundingClientRect().right;
      const { clientWidth, scrollWidth } = document.documentElement;
      return end <= clientWidth + 1 && scrollWidth <= clientWidth + 1;
    }, {}, current);
    step = 'keep short system events on one line within a narrow viewport';
    const mobileEvents = await readEvents();
    assert.ok(mobileEvents.every(event => event.right <= 361));
    for (const event of mobileEvents) assert.ok(event.linesAligned, JSON.stringify(event));

    for (const width of [320, 390]) {
      await page.setViewport({ width, height: 800 });
      for (const [thread, label] of [[current, 'Resolve thread'], [secondHistorical, 'Reopen thread']]) {
        step = `align Reply and ${label} below the editor at ${width}px`;
        const layout = await thread.evaluate((thread, { label, replyArea, replyForm, replySubmit }) => {
          const form = thread.querySelector(replyForm).getBoundingClientRect();
          const editor = thread.querySelector(replyArea).getBoundingClientRect();
          const footer = thread.querySelector('.mr-discussion-footer');
          const reply = footer.querySelector(replySubmit);
          const resolution = [...footer.querySelectorAll('button[type="button"]')]
            .find(button => button.textContent.trim() === label);
          const left = reply.getBoundingClientRect();
          const right = resolution.getBoundingClientRect();
          return {
            fullWidthEditor: form.width - editor.width <= 2,
            belowEditor: editor.bottom < Math.min(left.top, right.top),
            sameRow: Math.abs(left.top - right.top) <= 1,
            ordered: left.right < right.left,
            fits: left.left >= form.left && right.right <= form.right && form.right <= innerWidth,
            touchTargets: Math.min(left.height, right.height) >= 44,
            labelsFit: [reply, resolution].every(button => button.scrollWidth <= button.clientWidth + 1),
          };
        }, { label, replyArea, replyForm, replySubmit });
        assert.ok(Object.values(layout).every(Boolean), JSON.stringify(layout));
      }
    }
    await page.setViewport({ width: 1280, height: 800 });

    step = 'submit a thread reply with Ctrl+Enter';
    await clickButton(current, 'Collapse thread');
    await page.waitForFunction((item, text) => !item.innerText.includes(text), {}, current, body.current);
    await clickButton(current, 'Expand thread');
    const replyInput = await getReplyArea();
    await replyInput.focus();
    await replyInput.press('Enter');
    assert.equal(await replyInput.evaluate(input => input.value), '\n');
    await replyInput.press('Backspace');
    const submitShortcut = async () => {
      await page.keyboard.down('Control');
      try {
        await page.keyboard.press('Enter');
      } finally {
        await page.keyboard.up('Control');
      }
    };
    await submitShortcut();
    assert.equal(await replyInput.evaluate(input => input.value), '');
    assert.deepEqual(fixture.writes, []);
    await replyInput.type(body.reply);
    await submitShortcut();
    await page.waitForFunction((item, text) => item.innerText.includes(text), {}, current, body.reply);
    await waitForEmptyReply();
    check('Enter inserts a newline and Ctrl+Enter submits a nonempty thread reply', true);

    step = 'limit resolved threads to seven preview rows and restore the full thread on demand';
    const waitForThreadState = resolved => page.waitForFunction((item, resolved, text, reply) =>
      Boolean(item.querySelector('.mr-discussion-resolved')) === resolved &&
      item.querySelector('.mr-discussion-toggle')?.getAttribute('aria-expanded') === 'true' &&
      item.innerText.includes(text) && item.innerText.includes(reply),
    {}, current, resolved, body.current, body.reply);
    await clickButton(current, 'Resolve thread');
    await current.waitForSelector(previewToggle, { visible: true });
    assert.equal(await current.$(replyArea), null);
    assert.equal(await current.$$eval(diffRow, rows => rows.length), 7);
    assert.ok(await current.$eval('.mr-discussion-preview', preview =>
      getComputedStyle(preview, '::after').backgroundImage.startsWith('linear-gradient')));
    const expand = await current.waitForSelector(previewToggle, { visible: true });
    await expand.focus();
    await page.keyboard.press('Enter');
    await waitForThreadState(true);
    assert.ok(await current.$eval('.mr-discussion-toggle', button => button === document.activeElement));
    assert.equal(await current.$$eval(diffRow, rows => rows.length), 8);
    await clickButton(current, 'Collapse thread');
    await page.waitForFunction((item, text) => !item.innerText.includes(text), {}, current, body.current);
    await clickButton(current, 'Read more');
    await waitForThreadState(true);
    await clickButton(current, 'Reopen thread');
    await waitForThreadState(false);
    const postReply = text => ({ method: 'POST', path: `${discussionPath}/91/notes`, payload: { body: text } });
    const updateResolution = resolved => ({ method: 'PUT', path: `${discussionPath}/91`, payload: { resolved } });
    const manualWrites = [postReply(body.reply), updateResolution(true), updateResolution(false)];
    assert.deepEqual(fixture.writes, manualWrites);

    step = 'keep the thread resolved and preserve the draft after a rejected reply';
    await clickButton(current, 'Resolve thread');
    await clickButton(current, 'Read more');
    await waitForThreadState(true);
    fixture.rejectNextReply();
    await (await getReplyArea()).type(body.reopeningReply);
    await sendReply();
    await current.waitForSelector(`${replyForm} [role="alert"]`, { visible: true });
    await waitForThreadState(true);
    assert.equal(await current.$eval(replyArea, input => input.value), body.reopeningReply);
    const failedAttemptWrites = [...manualWrites, updateResolution(true), postReply(body.reopeningReply)];
    assert.deepEqual(fixture.writes, failedAttemptWrites);

    step = 'reopen a resolved thread after its reply is posted successfully';
    await sendReply();
    await waitForThreadState(false);
    await page.waitForFunction((item, text) => item.innerText.includes(text), {}, current, body.reopeningReply);
    await waitForEmptyReply();
    assert.deepEqual(fixture.writes, [
      ...failedAttemptWrites, postReply(body.reopeningReply), updateResolution(false),
    ]);

    const openLinkedVersion = async link => {
      await link.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await link.click();
      await page.waitForFunction((mrPath, file, version) => {
        const query = new URLSearchParams(location.search);
        return location.pathname === mrPath && query.get('version') === String(version) &&
          query.get('file') === file;
      }, {}, `/repository/${projectId}/merge-requests/${iid}`, filePath, lineChange.versionId);
      await page.waitForFunction(() => document.querySelector('.git-diff')?.innerText.includes('useCurrentSession'));
    };

    step = 'open the historical file in Changes without changing the current thread context';
    await clickButton(historical, 'View in Changes');
    await page.waitForFunction(file => {
      const query = new URLSearchParams(location.search);
      return query.get('version') === '40' && query.get('file') === file;
    }, {}, filePath);
    await page.waitForFunction(() => document.querySelector('.git-diff')?.innerText.includes('skipLegacySessionChecks'));
    const latest = '[data-open-latest-version]';
    const reviewControls = '.mr-review-actions button, button.mr-merge-action';
    const expectHeadActions = async enabled => page.waitForFunction((selector, enabled) => {
      const buttons = [...document.querySelectorAll(selector)];
      return buttons.length === 3 && buttons.every(button => button.disabled !== enabled);
    }, {}, reviewControls, enabled);
    await page.waitForSelector(latest, { visible: true });
    await expectHeadActions(false);
    await page.keyboard.down('Control');
    await page.keyboard.press('m');
    await page.keyboard.up('Control');
    assert.equal(await page.$('.mr-merge-dialog[open]'), null);

    step = 'reveal context in the inline Side-by-side view';
    const urlBeforeComparison = page.url();
    const split = '[data-split-diff]';
    assert.equal(await page.$('dialog:modal'), null);
    await clickButton(page, 'Side-by-side');
    const waitForSplitCode = text => page.waitForFunction(
      (selector, code) => document.querySelector(`${selector} table`)?.textContent.includes(code),
      {}, split, text,
    );
    await waitForSplitCode('skipLegacySessionChecks');
    const topGap = `${split} [data-split-diff-gap="top"] button`;
    const bottomGap = `${split} [data-split-diff-gap="bottom"] button`;
    await page.locator(topGap).click();
    await waitForSplitCode('// historical file start');
    assert.deepEqual(await page.$eval(`${split} tbody tr`, row =>
      [...row.cells].map(cell => cell.textContent.trim()),
    ), ['1// historical file start', '1// historical file start']);
    await page.locator(bottomGap).click();
    await waitForSplitCode('// continued context 20');
    assert.doesNotMatch(await page.$eval(split, element => element.textContent), /continued context 21/);
    await clickButton(page, 'Side-by-side');
    await page.waitForSelector(split, { hidden: true });
    assert.equal(page.url(), urlBeforeComparison);
    assert.match(await page.$eval('.git-diff', element => element.innerText), /skipLegacySessionChecks/);
    check('Side-by-side reveals context in chunks inline', true);

    await openDiscussion();
    assert.match((await snippet(await inspect(body.current, selectedRow)))[0].code, /useCurrentSession/);

    step = 'show GitLab’s actual line history in Changes and open the linked version';
    const hint = await page.waitForSelector(`.git-diff-discussion ${hintSelector}`);
    assert.ok(await hint.evaluate((node, text) => node.closest('.git-diff-discussion').innerText.includes(text), body.historical));
    const hintText = await hint.evaluate(node => node.textContent);
    assert.ok(hintText.includes(`${lineChange.author.name} changed this line in`));
    assert.equal(await hint.$eval('time', node => node.getAttribute('datetime')), lineChange.date);
    assert.equal(await hint.$eval('time', node => node.textContent), '3 hours ago');
    const versionLink = await hint.$('a');
    assert.equal(await versionLink.evaluate(node => node.textContent), `version ${lineChange.versionNumber} of the diff`);
    await openLinkedVersion(versionLink);
    await expectHeadActions(true);
    assert.equal(await page.$(latest), null);

    step = 'switch versions inside the same merge request from its Discussion panel';
    await clickButton(historical, 'View in Changes');
    await page.waitForFunction(() => document.querySelector('.git-diff')?.innerText.includes('skipLegacySessionChecks'));
    await openLinkedVersion(await historical.waitForSelector(`${hintSelector} a`));
    await clickButton(historical, 'View in Changes');
    await page.waitForFunction(() => document.querySelector('.git-diff')?.innerText.includes('skipLegacySessionChecks') &&
      document.querySelector('.git-diff > article')?.getBoundingClientRect().top < innerHeight / 2);
    await expectHeadActions(false);
    // The diff occupies the full width below the overview, including the sticky review sidebar.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await clickButton(page, 'Open latest version');
    await page.waitForFunction(() => !new URLSearchParams(location.search).has('version') &&
      document.querySelector('.git-diff')?.innerText.includes('useCurrentSession'));
    await expectHeadActions(true);
    check('Historical diffs block review and merge until the latest version is opened', true);

    step = 'prefer the first unresolved thread even when a later thread has an unread reply';
    fixture.addUnreadReply('91');
    const openDescription = () => page.locator('.mr-overview-segments button::-p-text(Description)').click();
    await openDescription();
    const reopenWithUnread = waitForNoteWrite('PUT');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(unread, { visible: true });
    await reopenWithUnread;
    const markLaterReplyRead = waitForNoteWrite('PUT');
    await openDiscussion();
    await waitForFirstUnresolvedThread();
    await page.waitForSelector(unread, { hidden: true });
    await markLaterReplyRead;
    check('Discussion scrolls to the first unresolved thread before later unread replies', true);

    step = 'restore unread state and detect a reply when all threads are resolved';
    fixture.resolveAllThreads();
    await openDescription();
    const reopenNote = waitForNoteWrite('PUT');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await reopenNote;
    await page.waitForSelector('.mr-overview-segments', { visible: true });
    assert.equal(await page.$(unread), null);
    const reply = fixture.addUnreadReply('93');
    const newestReply = fixture.addUnreadReply('91');
    const openWithReply = waitForNoteWrite('PUT');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(unread, { visible: true });
    await openWithReply;
    const markReplyRead = waitForNoteWrite('PUT');
    await openDiscussion();
    const waitForScrolledNote = id => page.waitForFunction(noteId => {
      const note = document.querySelector(`.mr-overview-content [data-mr-note-id="${noteId}"]`);
      const headerBottom = document.querySelector('.workbench-header').getBoundingClientRect().bottom;
      const top = note?.getBoundingClientRect().top;
      return top >= headerBottom && top < innerHeight / 2;
    }, {}, id).catch(async error => {
      const state = await page.evaluate(noteId => ({
        note: document.querySelector(`[data-mr-note-id="${noteId}"]`)?.getBoundingClientRect().top,
        header: document.querySelector('.workbench-header')?.getBoundingClientRect().bottom,
        scroll: window.scrollY,
      }), id);
      throw new Error(`Scroll did not reach note ${id}: ${JSON.stringify(state)}`, { cause: error });
    });
    await waitForScrolledNote(reply.id);
    check('Discussion opens a collapsed thread and scrolls to its first unread reply', true);
    await page.waitForSelector(unread, { hidden: true });
    await markReplyRead;
    assert.deepEqual(notePayload().s, [Date.parse(newestReply.updated_at), newestReply.id]);
    assert.equal(fixture.reviewNote.id, 1000);
    check('Discussion unread indicator and opening time persist in the same eyes note', true);
    await openDiscussion();
    await waitForScrolledNote(newestReply.id);
    check('Discussion scrolls to the latest update when no unread activity remains', true);
    step = 'reply to an individual comment while excluding system and read-position notes';
    const individual = '[data-mr-discussion-id="95"]';
    const start = individual + ' [data-start-thread]';
    await page.waitForSelector(start, { visible: true });
    assert.equal(await page.$('[data-mr-discussion-id="eyes"] [data-start-thread], .mr-discussion-system-event [data-start-thread]'), null);
    assert.equal(await page.$(individual + ' textarea'), null);
    await page.locator(start).click();
    await page.waitForSelector(individual + ' textarea:focus');
    await page.locator(individual + ' button::-p-text(Cancel)').click();
    await page.locator(start).click();
    const note = '    /approve\n    /close  \n';
    await page.locator(individual + ' textarea').fill(note);
    await page.locator(individual + ' [data-add-to-review]').click();
    await page.waitForSelector(start, { visible: true });
    assert.deepEqual(fixture.writes.at(-1), {
      method: 'POST', path: mrApiPath + '/draft_notes',
      payload: { note, in_reply_to_discussion_id: '95' },
    });
    await page.locator(start).click();
    await page.locator(individual + ' textarea').fill('Ready for the release notes.');
    await page.locator(individual + ' button[type=submit]').click();
    await page.waitForSelector(individual + ' .mr-discussion-replies .mr-discussion-note');
    assert.equal(await page.$(start), null);
    assert.deepEqual(fixture.writes.at(-1), {
      method: 'POST', path: discussionPath + '/95/notes',
      payload: { body: 'Ready for the release notes.' },
    });
    check('An ordinary note can start a thread now or in a private review', true);

    step = 'recover from an unknown diff version with the keyboard';
    await page.goto(`${base}/repository/${projectId}/merge-requests/${iid}?version=500`, { waitUntil: 'domcontentloaded' });
    const picker = '.mr-version-select summary';
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent === 'Version unavailable', {}, picker);
    await expectHeadActions(false);
    assert.equal(await page.$('.mr-version-select [aria-current]'), null);
    await page.focus(picker);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert.equal(await page.$eval('.mr-version-select button:focus', item => item.textContent), 'Latest version');
    await page.keyboard.press('Escape');
    assert.ok(await page.$('.mr-version-select details:not([open]) summary:focus'));
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !new URLSearchParams(location.search).has('version') &&
      document.querySelector('.git-diff')?.innerText.includes('useCurrentSession'));
    await expectHeadActions(true);
    assert.equal(await page.$eval(picker + ':focus', item => item.textContent), 'Latest version');
    check('An unavailable version is clearly labelled and the keyboard can restore the latest version', true);
    assert.deepEqual(errors, []);
    check('Discussion groups repeated system events, shows the original diff and supports thread actions', true);
  } catch (error) {
    const visibleText = await page.evaluate((step, currentNote) => {
      if (step.includes('system events')) {
        return document.querySelector('.mr-overview-content')?.innerText.slice(-500);
      }
      const current = [...document.querySelectorAll('.mr-discussion-thread')]
        .find(thread => thread.innerText.includes(currentNote));
      return current?.innerText.slice(-500) ?? document.body.innerText.slice(0, 500);
    }, step, body.current).catch(() => '');
    check(`Discussion can ${step}`, false, [error.stack ?? error.message, visibleText, ...errors].filter(Boolean).join('\n'));
  } finally {
    await context.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    await checkDiscussion({
      browser,
      base: process.env.BASE ?? 'http://localhost:1420',
      check(label, passed, details) {
        if (passed) console.log(`✓ ${label}`);
        else {
          console.error(`✗ ${label}\n${details}`);
          process.exitCode = 1;
        }
      },
    });
  } finally {
    await browser.close();
  }
}
