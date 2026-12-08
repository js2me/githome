import assert from 'node:assert/strict';

const fileCount = 10_000;
const pairsPerFile = 250;
const pageSize = 100;
const totalPages = fileCount / pageSize;

const filePath = (index) =>
  `src/batch-${String(Math.floor(index / pageSize)).padStart(2, '0')}/file-${String(index + 1).padStart(5, '0')}.ts`;

const discussionId = (index) => `stress-${index + 1}`;
const noteBody = (index) => `Review thread for ${filePath(index)}`;

export const reviewPatch = (pairs) => [
  `@@ -1,${pairs} +1,${pairs} @@`,
  ...Array.from({ length: pairs }, (_, i) => `-export const line${i} = "before one two";`),
  ...Array.from({ length: pairs }, (_, i) => `+export const line${i} = "after two one";`),
].join('\n');

export const createReviewStressFixture = () => {
  const diff = reviewPatch(pairsPerFile);
  assert.equal(diff.match(/^\+/gm)?.length, pairsPerFile);
  assert.equal(diff.match(/^-/gm)?.length, pairsPerFile);
  return { paginate: (url) => paginateStressFixture(url, diff) };
};

const paginateStressFixture = ({ pathname, searchParams }, diff) => {
    const isDiff = pathname.endsWith('/155/diffs_batch.json');
    const isDiscussion = pathname.endsWith('/155/discussions');
    const status = 200;
    const contentType = 'application/json';
    if (pathname.endsWith('/155/diffs_metadata.json')) {
      return { status, contentType, body: JSON.stringify({
        size: fileCount,
        real_size: String(fileCount),
        added_lines: fileCount * pairsPerFile,
        removed_lines: fileCount * pairsPerFile,
        render_overflow_warning: false,
      }) };
    }
    if (!isDiff && !isDiscussion) return;

    const page = Number(searchParams.get('page') ?? 1);
    assert.ok(Number.isInteger(page) && page >= 1 && page <= totalPages, `unexpected stress page ${page}`);
    assert.equal(Number(searchParams.get('per_page')), pageSize);
    const items = Array.from({ length: pageSize }, (_, offset) => {
      const index = (page - 1) * pageSize + offset;
      const path = filePath(index);
      if (isDiff) {
        return {
          old_path: path, new_path: path, diff,
          added_lines: pairsPerFile, removed_lines: pairsPerFile,
        };
      }
      return {
        id: discussionId(index),
        individual_note: false,
        notes: [{
          id: index + 1, body: noteBody(index), created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z', author: { id: 1, name: 'Reviewer', username: 'reviewer' },
          resolvable: true, resolved: false,
          position: { position_type: 'text', old_path: path, new_path: path, old_line: 1 },
        }],
      };
    });
    return {
      status, contentType,
      headers: {
        'X-Page': page,
        'X-Next-Page': page < totalPages ? page + 1 : '',
        'X-Total-Pages': totalPages,
      },
      body: JSON.stringify(isDiff ? { diff_files: items } : items),
    };
};

const observeLoad = async (page, row) => page.evaluateOnNewDocument((rowSelector) => {
  const metrics = window.__reviewStress = {
    diffFiles: 0, changedLines: 0, diffPages: 0, openThreads: 0, discussionPages: 0,
    firstDiffMs: null, lastDiffMs: null, lastDiscussionMs: null, firstTreeMs: null, longTasks: [],
  };
  new PerformanceObserver((list) => {
    metrics.longTasks.push(...list.getEntries().map(({ startTime, duration }) => ({ startTime, duration })));
  }).observe({ type: 'longtask', buffered: true });
  const diffPages = new Set();
  const discussionPages = new Set();
  const json = Response.prototype.json;
  Response.prototype.json = async function (...args) {
    const data = await json.apply(this, args);
    if (this.url.includes('/155/diffs_batch.json')) {
      const page = new URL(this.url).searchParams.get('page');
      if (diffPages.has(page)) return data;
      diffPages.add(page);
      metrics.firstDiffMs ??= performance.now();
      metrics.lastDiffMs = performance.now();
      metrics.diffPages = diffPages.size;
      metrics.diffFiles += data.diff_files.length;
      for (const file of data.diff_files) metrics.changedLines += file.added_lines + file.removed_lines;
    }
    if (/\/155\/discussions(?:\?|$)/.test(this.url)) {
      const page = new URL(this.url).searchParams.get('page');
      if (discussionPages.has(page)) return data;
      discussionPages.add(page);
      metrics.lastDiscussionMs = performance.now();
      metrics.discussionPages = discussionPages.size;
      metrics.openThreads += data.filter(({ notes }) => notes.some((note) => note.resolvable && !note.resolved)).length;
    }
    return data;
  };
  const checkTree = () => {
    if (metrics.firstDiffMs !== null && document.querySelector(rowSelector)) metrics.firstTreeMs = performance.now();
    else requestAnimationFrame(checkTree);
  };
  requestAnimationFrame(checkTree);
}, row);

const measureJump = async (page, row, card, index) => {
  const path = filePath(index);
  await page.locator('.changes-file-tree__search-input').fill(path.split('/').at(-1));
  const selector = `${row}[title="${path}"]`;
  await page.waitForSelector(selector, { timeout: 15000 });
  return page.$eval(selector, (button, { id, threadId, body, file }) => {
    const target = document.getElementById(id);
    const documentTop = target ? Math.round(target.getBoundingClientRect().top + scrollY) : null;
    const documentHeight = document.scrollingElement.scrollHeight;
    // Once Chromium saturates the layout coordinates, jumping to the bottom
    // can reveal thousands of placeholders at once. Report the unreachable
    // target without triggering that unrelated mass mount.
    if (documentTop !== null && documentTop >= documentHeight - 1) {
      return { file, codeMs: null, threadMs: null, documentTop, reason: 'outside scrollable document' };
    }
    const isVisible = (element) => {
      const rect = element?.getBoundingClientRect();
      return Boolean(rect && rect.height > 0 && rect.top < innerHeight && rect.bottom > 0);
    };
    const started = performance.now();
    button.click();
    return new Promise((resolve) => {
      let codeMs = null;
      let threadMs = null;
      const measure = () => {
        const elapsed = Math.round(performance.now() - started);
        const article = document.getElementById(id);
        const firstCode = article?.querySelector('.git-diff-code code');
        if (codeMs === null && isVisible(firstCode)) codeMs = elapsed;
        const thread = article?.querySelector(`[data-diff-row-id="thread:${threadId}"] .git-diff-discussion`);
        if (threadMs === null && isVisible(thread) && thread.textContent.includes(body) &&
            article.querySelector('.git-diff-line--has-visible-thread')) threadMs = elapsed;

        if ((codeMs === null || threadMs === null) && elapsed < 2500) {
          requestAnimationFrame(measure);
          return;
        }
        resolve({ file, codeMs, threadMs,
          documentTop: article ? Math.round(article.getBoundingClientRect().top + scrollY) : null,
          scrollY: Math.round(scrollY),
        });
      };
      requestAnimationFrame(measure);
    });
  }, { id: card(path), threadId: discussionId(index), body: noteBody(index), file: index + 1 });
};

export const measureReviewStress = async ({ page, base, setFixture, row, card }) => {
  setFixture(createReviewStressFixture());
  await page.setViewport({ width: 1280, height: 800 });
  await observeLoad(page, row);
  console.log(`Loading ${fileCount} files, ${pairsPerFile * 2} changed lines and one open thread per file`);
  await page.goto(`${base}/repository/1/merge-requests/155`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction((count) => {
    const metrics = window.__reviewStress;
    return metrics?.firstTreeMs !== null && metrics?.diffFiles === count && metrics.openThreads === count &&
      document.querySelectorAll('.git-diff > article').length === count;
  }, { timeout: 180000, polling: 200 }, fileCount);

  const load = await page.evaluate(() => {
    const { longTasks, ...load } = window.__reviewStress;
    const tasks = longTasks.filter(({ startTime, duration }) => startTime + duration >= load.firstDiffMs);
    return {
      ...load,
      allFilesObservedMs: performance.now(),
      longestTaskMs: Math.max(0, ...tasks.map(({ duration }) => duration)),
      documentHeightPx: document.scrollingElement.scrollHeight,
      fullCards: document.querySelectorAll('.git-diff > article > header').length,
    };
  });
  assert.equal(load.diffPages, totalPages);
  assert.equal(load.discussionPages, totalPages);
  assert.equal(load.changedLines, fileCount * pairsPerFile * 2);
  console.log(JSON.stringify({ name: 'large review load', ...load }));

  const jumps = [];
  for (const index of [0, 2_499, 4_999, fileCount - 1]) {
    const jump = await measureJump(page, row, card, index);
    jumps.push(jump);
    console.log(JSON.stringify({ name: 'large review jump', ...jump }));
  }
  const failures = jumps.filter(({ codeMs, threadMs }) => codeMs === null || threadMs === null);
  assert.equal(failures.length, 0, `could not reach visible code and an open thread in files ${failures.map(({ file }) => file).join(', ')}`);
};
