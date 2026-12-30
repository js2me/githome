import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { swipeHistory } from './history-gestures.mjs';
import { mockProxy } from './mock-proxy.mjs';
import { watchDrawerTransition } from './workspace/drawer-transition.mjs';
import { assertProjectSidebar } from './workspace/project-sidebar.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const accounts = ['alpha', 'beta'].map((id) => ({
  id,
  provider: 'gitlab',
  gitToken: `token-${id}`,
  gitlabUrl: `https://${id}.gitlab.test`,
}));
const reviewFiles = Array.from({ length: 13 }, (_, index) => ({
  old_path: `src/file-${index}.ts`,
  new_path: `src/file-${index}.ts`,
  diff: '@@ -0,0 +1,40 @@\n' + '+const value = 1;\n'.repeat(40),
}));
const newReviewTitle = 'New GitLab review notes';
const blobSha = 'cf5f6b59c0'.padEnd(40, 'a');
const blobFile = 'src/app/content.tsx';
const blobContent = Array.from({ length: 190 }, (_, index) => `export const line${index + 1} = ${index + 1};`).join('\n');

const page = await browser.newPage();
page.setDefaultTimeout(8000);
let stage;
const errors = [];
try {
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument((items) => {
    if (window !== window.top || location.origin === 'null') return;
    localStorage.setItem('githome.language', 'en');
    if (!localStorage.getItem('githome:connections')) {
      localStorage.setItem('githome:connections', JSON.stringify({ items, activeId: items[0].id }));
    }
    const pending = [];
    const listeners = new Set();
    window.githomeDesktop = {
      platform: 'linux',
      systemLinks: {
        getState: async () => ({ available: true, enabled: true }),
        syncGitlabs: async () => {},
        takePending: async () => pending.splice(0),
        subscribe: (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      },
    };
    window.deliverDesktopLinks = (...links) => {
      pending.push(...links);
      for (const listener of listeners) listener();
    };
    if (location.pathname.endsWith('/files')) {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (text) => { window.copiedFileValue = text; } },
      });
      window.githomeAi = {
        subscribe: () => () => {},
        cancel: async () => {},
        run: async (request) => {
          window.lastSourceAiTurn = request;
          return { status: 'ok', threadId: 'source-thread', text: 'This line exports a constant.' };
        },
      };
    }
  }, [...accounts, { id: 'github', provider: 'github', gitToken: 'token-github' }]);

  const reads = [];
  const writes = [];
  let alphaHead = 'head';
  page.on('pageerror', (error) => errors.push(error.message));
  const githubPull = {
    number: 7, title: 'GitHub review', state: 'open', user: { login: 'octo' },
    html_url: 'https://github.com/octo/demo/pull/7',
    head: { ref: 'feature', sha: 'head' }, base: { ref: 'main', sha: 'base' },
  };
  await mockProxy(page, '*/forge-proxy/github/*', (request) => {
    const path = new URL(request.url()).pathname;
    let body = [];
    if (path.endsWith('/pulls/7')) body = githubPull;
    else if (path.endsWith('/user')) body = githubPull.user;
    else if (path.endsWith('/check-runs')) body = { check_runs: [] };
    else if (path.endsWith('/actions/runs')) body = { workflow_runs: [] };
    else if (path.endsWith('/requested_reviewers')) body = { users: [], teams: [] };
    return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await mockProxy(page, '*/git-proxy/*', async (request) => {
    const { pathname, searchParams } = new URL(request.url());
    const [, , host, , , ...segments] = pathname.split('/');
    const path = '/' + segments.join('/');
    const id = host.split('.')[0];
    const headers = request.headers();
    const token = headers['private-token'];
    const namespace = { id: 100, name: 'team', path: 'team', kind: 'group' };
    const project = {
      avatar_url: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>'),
      id: 77, name: `Project ${id}`, name_with_namespace: `team / ${id}`,
      path_with_namespace: 'team/demo', namespace, default_branch: 'main',
      web_url: `https://${host}/team/demo`,
    };
    const user = { id: 21, name: `User ${id}`, username: id };
    const date = '2026-01-01T10:00:00Z';
    const mr = {
      id: 101, iid: 7, project_id: 77, title: `Review ${id}`,
      description: `Description ${id}`, author: user, reviewers: [], assignees: [],
      state: 'opened', draft: false, detailed_merge_status: 'mergeable', labels: [],
      source_branch: 'feature', target_branch: 'main', created_at: date, updated_at: date,
      web_url: `https://${host}/team/demo/-/merge_requests/7`,
      references: { short: '!7', full: 'team/demo!7' },
      diff_refs: { base_sha: 'base', start_sha: 'start', head_sha: id === 'alpha' ? alphaHead : 'head' },
    };
    const issue = {
      id: 101, iid: 7, project_id: 77, title: `Issue ${id}`,
      author: user, state: 'opened', assignees: [], labels: [], user_notes_count: 0,
      created_at: date, updated_at: date, web_url: `https://${host}/team/demo/-/issues/7`,
    };
    const projectMetadata = path === '/projects' ||
      /^\/(?:projects\/[^/]+|users\/\d+\/contributed_projects)$/.test(path);
    if (projectMetadata || path.startsWith('/projects/')) reads.push({ id, token, path });
    if (path.startsWith('/projects/77/repository/commits/')) {
      const revision = decodeURIComponent(path.split('/').at(-1));
      return request.respond({
        status: revision === blobSha.slice(0, 10) ? 200 : 404,
        contentType: 'application/json',
        body: JSON.stringify({ id: blobSha }),
      });
    }
    if (path === `/projects/77/repository/files/${encodeURIComponent(blobFile)}/raw`) {
      const correctRef = searchParams.get('ref') === blobSha;
      return request.respond({
        status: correctRef ? 200 : 404,
        contentType: 'text/plain',
        body: blobContent,
      });
    }
    if (path === '/projects/77/repository/files/docs%2Fguide.md/raw') {
      return request.respond({ status: 200, contentType: 'text/plain', body: '# Guide\n' });
    }
    const usageProjects = [80, 78, 79].map(projectId => ({
      ...project,
      id: projectId,
      name: `Project ${projectId}`,
      path_with_namespace: `team/project-${projectId}`,
      web_url: `https://${host}/team/project-${projectId}`,
    }));
    let body = [];
    if (path === '/user' || path === '/users/21') body = user;
    else if (path.endsWith('/contributed_projects')) body = usageProjects;
    else if (pathname.endsWith('/api/graphql') && request.postData()?.includes('GitHomeFrecentProjects')) {
      body = id === 'alpha'
        ? { data: { frecentProjects: [{ id: 'gid://gitlab/Project/78' }, { id: 'gid://gitlab/Project/80' }] } }
        : { errors: [{ message: 'Field frecentProjects does not exist', extensions: { code: 'undefinedField' } }] };
    }
    else if (/^\/projects\/(78|79|80)$/.test(path)) body = usageProjects.find(project => path.endsWith(`/${project.id}`));
    else if (path === '/projects/77' || path === '/projects/team%2Fdemo') body = project;
    else if (path.endsWith('/repository/readme')) body = { file_name: 'README.md', content: '# Demo' };
    else if (path === '/projects/77/merge_requests') body = [mr];
    else if (path.endsWith('/merge_requests/7')) body = mr;
    else if (path.endsWith('/merge_requests/8')) {
      body = {
        ...mr, id: 102, iid: 8, title: newReviewTitle,
        web_url: mr.web_url.replace(/7$/, '8'),
        references: { short: '!8', full: 'team/demo!8' },
      };
    }
    else if (path.endsWith('/issues/7')) body = issue;
    else if (path.endsWith('/approvals')) body = { approved_by: [], approvals_required: 0, approvals_left: 0 };
    else if (path.endsWith('/diffs_batch.json')) {
      body = { diff_files: path.endsWith('/8/diffs_batch.json') ? reviewFiles : [] };
    }
    else if (path === '/markdown') body = { html: '' };
    else if (request.method() === 'POST' && /\/(notes|discussions)$/.test(path)) {
      const comment = JSON.parse(request.postData()).body;
      writes.push({ id, token, path, comment });
      const note = { id: 301, body: comment, author: user, created_at: date };
      body = path.endsWith('/notes') ? note : { id: 'thread-301', notes: [note] };
    }
    await request.respond({
      status: 200,
      contentType: 'application/json',
      headers: projectMetadata ? { 'Cache-Control': 'no-store' } : undefined,
      body: JSON.stringify(body),
    });
  });

  const reviewPath = '/repository/77/merge-requests/7';
  const issuePath = '/repository/77/issues/7';
  const url = (path, account) => `${base}${path}?account=${account}`;
  const heading = (title) => page.locator(`::-p-aria([name=${JSON.stringify(title)}][role="heading"])`).setTimeout(8000).wait();
  const tab = (title) => `.workbench-tab-target[title$="${title}"]`;
  const activeTabLayout = (label) => page.$eval(`${tab(label)}[aria-current="page"]`, (button) => {
    const title = button.querySelector('.workbench-tab-title');
    const address = button.querySelector('.workbench-tab-account');
    const close = button.nextElementSibling;
    return {
      titleWidth: title.clientWidth,
      titleTextWidth: title.scrollWidth,
      addressWidth: address.clientWidth,
      addressTextWidth: address.scrollWidth,
      closeOverlaps: address.getBoundingClientRect().right > close.getBoundingClientRect().left,
      tooltip: button.title,
    };
  });
  const clickTab = (title) => page.locator(tab(title)).click();
  const refreshWorkspace = async () => {
    await page.keyboard.down('Control');
    await page.keyboard.press('r');
    await page.keyboard.up('Control');
  };
  const draft = '.mr-overview-content textarea';
  const selectDiscussion = () => page.locator('.mr-overview-segments button::-p-text(Discussion)').click();
  const waitDraft = (selector, value) => page.waitForFunction(
    (selector, value) => document.querySelector(selector)?.value === value, { timeout: 8000 }, selector, value,
  );

  const installAndroidBridge = () => page.evaluateOnNewDocument(() => {
    if (window !== window.top || location.origin === 'null') return;
    if (sessionStorage.getItem('test-android-only')) delete window.githomeDesktop;
    window.androidBridge = {};
    window.androidMinimized = false;
    window.Capacitor = {
      PluginHeaders: [{
        name: 'App',
        methods: [
          { name: 'addListener', rtype: 'callback' },
          { name: 'minimizeApp', rtype: 'promise' },
        ],
      }],
      nativeCallback(_plugin, _method, { eventName }, callback) {
        if (eventName === 'backButton') {
          window.sendAndroidBack = (canGoBack) => callback({ canGoBack });
        }
        return 'android-back';
      },
      nativePromise(_plugin, method) {
        if (method === 'minimizeApp') window.androidMinimized = true;
        return Promise.resolve();
      },
    };
  });
  const pressAndroidBack = async (canGoBack) => {
    await page.waitForFunction(() => typeof window.sendAndroidBack === 'function');
    await page.evaluate(hasHistory => window.sendAndroidBack(hasHistory), canGoBack);
  };
  const back = async (canGoBack, path) => {
    await pressAndroidBack(canGoBack);
    await page.waitForFunction(expected => location.href === expected, {}, url(path, 'alpha'));
    assert.equal(await page.evaluate(() => window.androidMinimized), false);
  };

  const workspaceTrigger = '.workbench-picker .workbench-picker-button';
  const workspacePopup = '.workbench-picker nav[aria-label="Navigation tree"]';

  const visibleMobileTabs = () => page.$$eval('footer .workbench-tab', tabs =>
    tabs.filter(tab => tab.getClientRects().length)
      .map(tab => (tab.querySelector('.workbench-tab-title') ?? tab).textContent.trim()));

  const checkPageScroll = async (mobile, open = false) => {
    const state = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return {
        footer: parseFloat(style.scrollPaddingBottom) > 0,
        contained: style.overscrollBehaviorX === 'contain',
        locked: style.overflowY === 'hidden',
      };
    });
    assert.deepEqual(state, { footer: mobile, contained: mobile, locked: open });
  };

  const checkMobileFooter = async () => {
    await checkPageScroll(true);
    const layout = await page.$eval('footer.workbench-footer', footer => {
      const bounds = footer.getBoundingClientRect();
      const toolbar = footer.querySelector('.workbench-toolbar');
      const picker = footer.querySelector('.workbench-picker-button');
      const tabs = footer.querySelector('.workbench-tab-scroll');
      const brand = toolbar.querySelector('.workbench-brand').getBoundingClientRect();
      const settings = toolbar.querySelector('button[aria-label="Settings"]').getBoundingClientRect();
      const visible = [...tabs.children].filter(tab => tab.getClientRects().length);
      const current = tabs.querySelector('[aria-current="page"]');
      return {
        atBottom: bounds.bottom === innerHeight && visible[0].getBoundingClientRect().bottom === innerHeight &&
          picker.getBoundingClientRect().bottom === innerHeight - 16 && settings.bottom <= innerHeight - 16,
        settingsAfterLogo: settings.left === brand.right && settings.right <= tabs.getBoundingClientRect().left,
        pickerAtRight: picker.getBoundingClientRect().right === innerWidth,
        onlyActive: visible.length === 1 && visible[0].contains(current),
        fits: tabs.scrollWidth === tabs.clientWidth && toolbar.scrollWidth === toolbar.clientWidth,
        touchTargets: [...toolbar.querySelectorAll(':scope > button, .workbench-tab-close, .workbench-tools > button, .workbench-picker-button')]
          .filter(button => button.getClientRects().length)
          .every(button => button.offsetHeight >= 44 && button.offsetWidth >= 44),
        contentVisible: document.querySelector('main').getBoundingClientRect().bottom <= bounds.top + 1,
      };
    });
    assert.deepEqual(layout, {
      atBottom: true, settingsAfterLogo: true, pickerAtRight: true, onlyActive: true, fits: true, touchTargets: true, contentVisible: true,
    });
  };

  const createDrag = async () => {
    const input = await page.createCDPSession();
    return async (x, y, dx, dy, releaseDelay = 0, beforeRelease) => {
      await input.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: [{ x, y }],
      });
      try {
        for (let step = 1; step <= 8; step++) {
          await new Promise(resolve => setTimeout(resolve, 20));
          await input.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: x + dx * step / 8, y: y + dy * step / 8 }],
          });
        }
        if (releaseDelay) await new Promise(resolve => setTimeout(resolve, releaseDelay));
        await beforeRelease?.();
      } finally {
        await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    };
  };

  const checkWorkspaceDrawer = async (drag) => {
    stage = 'open and dismiss the workspace drawer from the right edge on mobile';
    const workspaceExpanded = () => page.$eval(workspaceTrigger, trigger => trigger.getAttribute('aria-expanded') === 'true');
    const drawerHidden = () => page.waitForSelector(workspacePopup, { hidden: true });
    const atBottomOrigin = () => page.$eval(workspacePopup, pane => {
      const bounds = pane.getBoundingClientRect();
      return bounds.left === 0 && Math.abs(bounds.top - innerHeight) < 1;
    });
    const drawerOpen = () => page.waitForFunction(selector => {
      const pane = document.querySelector(selector);
      const bounds = pane?.getBoundingClientRect();
      return bounds && !pane.getAnimations().length &&
        Math.abs(bounds.right - innerWidth) < 1 && Math.abs(bounds.bottom - innerHeight) < 1;
    }, {}, workspacePopup);
    await drag(205, 190, -105, 5);
    await drag(255, 190, -15, -100);
    await drag(325, 190, -30, 0);
    assert.equal(await workspaceExpanded(), false);
    await drawerHidden();
    await page.evaluate(() => window.scrollTo(0, 0));
    // Match the failed swipes in the recording, which start well inside the edge.
    const checkOpening = await watchDrawerTransition(page, workspacePopup);
    await drag(255, 190, -155, 24, 0, async () => {
      assert.equal(await workspaceExpanded(), false);
      assert.ok(await page.$eval(workspacePopup, pane =>
        getComputedStyle(pane).visibility === 'visible' &&
        Math.abs(innerWidth - pane.getBoundingClientRect().left - 155) < 2));
    });
    await drawerOpen();
    await checkOpening();
    await checkPageScroll(true, true);
    assert.equal(await workspaceExpanded(), true);
    assert.equal(await page.$eval('#mr-files-pane', pane => pane.dataset.mobileOpen), 'false');
    const checkClosing = await watchDrawerTransition(page, workspacePopup);
    await drag(130, 190, 115, 4);
    await drawerHidden();
    await checkClosing();
    await checkPageScroll(true);
    assert.ok(await atBottomOrigin());
    assert.equal(await workspaceExpanded(), false);
    assert.equal(page.url(), url(reviewPath, 'alpha'));

    await page.tap(workspaceTrigger);
    await drawerOpen();
    await page.touchscreen.tap(16, 80);
    await drawerHidden();
    await page.tap(workspaceTrigger);
    await drawerOpen();
    const top = await page.$eval(workspacePopup, pane => pane.getBoundingClientRect().top);
    await drag(190, Math.round(top + 10), 5, 95);
    await drawerHidden();
    await page.tap(workspaceTrigger);
    await drawerOpen();
    await pressAndroidBack(true);
    await drawerHidden();
    assert.equal(page.url(), url(reviewPath, 'alpha'));

    stage = 'restore the bottom sheet origin even when reduced motion skips transitionend';
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    try {
      await drag(255, 190, -155, 4);
      await drawerOpen();
      await drag(130, 190, 115, 4);
      await drawerHidden();
      assert.ok(await atBottomOrigin());
    } finally {
      await page.emulateMediaFeatures([]);
    }

    stage = 'keep only the current tab and right-hand workspace switcher above the system gesture area';
    const viewport = page.viewport();
    try {
      await page.setViewport({ ...viewport, width: 320 });
      await page.evaluate(() => {
        document.documentElement.style.setProperty('--safe-area-inset-bottom', '16px');
        window.scrollTo(0, document.documentElement.scrollHeight);
      });
      await checkMobileFooter();
      stage = 'fit the workspace sheet and touch targets on a narrow phone';
      await page.tap(workspaceTrigger);
      await drawerOpen();
      const mobileLayout = await page.$eval(workspacePopup, pane => {
        const summary = pane.querySelector('.workspace-drawer-heading');
        const list = pane.querySelector('.workspace-drawer-list');
        const title = pane.querySelector('[data-workbench-option="tab"] .workspace-tree-title');
        const originalTitle = title.textContent;
        const originalHeight = title.offsetHeight;
        title.textContent = 'VeryLongMergeRequestTitle'.repeat(5);
        const wraps = title.offsetHeight > originalHeight && title.scrollWidth <= title.clientWidth;
        const fits = pane.scrollWidth <= pane.clientWidth;
        title.textContent = originalTitle;
        return {
          fits,
          wraps,
          controlsOutsideScroll: summary.getBoundingClientRect().bottom <= list.getBoundingClientRect().top &&
            list.getBoundingClientRect().bottom <= innerHeight - 16,
          bottomSheet: pane.getBoundingClientRect().left === 0 && pane.getBoundingClientRect().top > 0,
          touchTargets: [...pane.querySelectorAll('button')].every(button =>
            button.offsetWidth >= 44 && button.offsetHeight >= 44),
        };
      });
      assert.deepEqual(mobileLayout, { fits: true, wraps: true, controlsOutsideScroll: true, bottomSheet: true, touchTargets: true });
      assert.equal(await page.$(`${workspacePopup} [data-workbench-option="branch"]`), null);
      await page.tap(`${workspacePopup} .workspace-drawer-heading [aria-pressed="false"]`);
      await page.waitForSelector(`${workspacePopup} [data-workbench-option="branch"]`, { visible: true });
      await page.tap(`${workspacePopup} .workspace-drawer-heading > button`);
      await drawerHidden();
    } finally {
      await page.evaluate(() => {
        document.documentElement.style.removeProperty('--safe-area-inset-bottom');
        window.scrollTo(0, 0);
      });
      await page.setViewport(viewport);
    }

    stage = 'remember the mobile Projects view after closing the drawer and reloading';
    const projectBranch = `${workspacePopup} [data-workbench-option="branch"]`;
    const drawerView = () => page.evaluate(() => localStorage.getItem('githome:mobile-workspace-view'));
    await page.tap(workspaceTrigger);
    await drawerOpen();
    assert.ok(await page.$(projectBranch));
    assert.equal(await drawerView(), 'projects');
    await page.reload();
    await heading('Review alpha');
    await page.tap(workspaceTrigger);
    await drawerOpen();
    assert.ok(await page.$(projectBranch));

    stage = 'remember switching the mobile workspace back to Tabs';
    await page.tap(`${workspacePopup} .workspace-drawer-heading [aria-pressed="false"]`);
    await page.waitForSelector(`${workspacePopup} .workspace-tab-list`, { visible: true });
    assert.equal(await drawerView(), 'tabs');
    await page.tap(`${workspacePopup} .workspace-drawer-heading > button`);
    await drawerHidden();
  };

  const checkAndroidFileBack = async () => {
    stage = 'close a mobile repository file before going back in history';
    const mobileFile = 'main button[aria-label="Back to file list"]';
    const mobileTree = 'main .repository-files-tree';
    const startPath = '/repository/77';
    await page.setViewport({ width: 390, height: 780, isMobile: true, hasTouch: true });
    await page.goto(url(startPath, 'alpha'));
    await heading('README.md');
    const alphaBlob = `https://alpha.gitlab.test/team/demo/-/blob/${blobSha.slice(0, 10)}/${blobFile}`;
    await page.evaluate(link => window.deliverDesktopLinks(link), alphaBlob);
    await page.waitForSelector(mobileFile, { visible: true });
    const openedFileUrl = page.url();
    await page.tap('footer button[aria-label="Settings"]');
    await page.waitForSelector('dialog[open]', { visible: true });
    await pressAndroidBack(true);
    await page.waitForSelector('dialog[open]', { hidden: true });
    await page.waitForSelector(mobileFile, { visible: true });
    await pressAndroidBack(true);
    await page.waitForSelector(mobileTree, { visible: true });
    await page.waitForSelector(mobileFile, { hidden: true });
    assert.equal(page.url(), openedFileUrl);
    await back(true, startPath);

    stage = 'close a mobile file opened directly without Android history';
    await page.goto(openedFileUrl);
    await page.waitForSelector(mobileFile, { visible: true });
    await pressAndroidBack(false);
    await page.waitForSelector(mobileTree, { visible: true });
    await page.waitForSelector(mobileFile, { hidden: true });
    assert.equal(page.url(), openedFileUrl);
    await back(false, '/');
  };

  if (process.env.GITHOME_ANDROID_FILES_BACK === '1') {
    await installAndroidBridge();
    await checkAndroidFileBack();
    assert.deepEqual(errors, []);
    console.log('✓ Android Back closes Files before navigating, with or without browser history');
    await browser.close();
    process.exit(0);
  }

  if (process.env.GITHOME_WORKSPACE_DRAWER === '1') {
    await installAndroidBridge();
    await page.goto(url(reviewPath, 'alpha'));
    await heading('Review alpha');
    await page.hover(workspaceTrigger);
    await page.waitForSelector(workspacePopup, { visible: true });
    assert.ok(await page.$eval(workspacePopup, pane =>
      pane.getBoundingClientRect().top >= pane.closest('aside').getBoundingClientRect().bottom - 1));
    await page.mouse.move(1000, 100);
    await page.waitForSelector(workspacePopup, { hidden: true });
    await page.setViewport({ width: 390, height: 780, isMobile: true, hasTouch: true });
    await page.goto(url(reviewPath, 'alpha'));
    await heading('Review alpha');
    const drag = await createDrag();
    await checkWorkspaceDrawer(drag);

    stage = 'keep the MR filter swipe in the wider workspace start area';
    await page.goto(url('/repository/77/merge-requests', 'alpha'));
    const row = 'main [data-mr-list-rows] > li:first-child > button';
    await page.waitForSelector(row, { visible: true });
    await page.waitForSelector(workspaceTrigger, { visible: true });
    const rowY = await page.$eval(row, button => {
      const { top, height } = button.getBoundingClientRect();
      return Math.round(top + height / 2);
    });
    await drag(255, rowY, -150, 4);
    await page.waitForSelector('[data-mr-list-filter="mine"][aria-pressed="true"]');
    assert.equal(await page.$eval(workspaceTrigger, trigger => trigger.getAttribute('aria-expanded')), 'false');
    assert.deepEqual(errors, []);
    console.log('✓ Workspace accepts wider mobile swipes without taking over MR filters');
    await browser.close();
    process.exit(0);
  }

  stage = 'open workspace links with the middle mouse button';
  {
    const list = url('/repository/77/merge-requests', 'alpha');
    await page.goto(list);
    const initialPages = (await browser.pages()).length;
    for (const [selector, path] of [
      ['.workbench-breadcrumbs a', '/group/team'],
      ['.workbench-sections button[title="Team"]', '/repository/77/team'],
      ['[data-mr-list-rows] button[aria-haspopup="dialog"]', '/users/21'],
      ['[data-mr-list-rows] button[aria-describedby]', reviewPath],
    ]) {
      await page.waitForSelector(selector);
      await page.click(selector, { button: 'middle' });
      assert.equal(page.url(), list);
      const target = '.workbench-item-tab:last-child .workbench-tab-target';
      await page.waitForSelector(target);
      await page.click(target);
      await page.waitForFunction(expected => location.href === expected, {}, url(path, 'alpha'));
      const selected = '.workbench-item-tab[data-current="true"] .workbench-tab-target';
      await page.waitForSelector(selected);
      await page.click(selected, { button: 'middle' });
      await page.goto(list);
    }
    await page.goto(url('/', 'alpha'));
    const project = '.home-project-row[data-workspace-href]';
    await page.waitForSelector(project);
    const projectUrl = await page.$eval(project, button => new URL(button.dataset.workspaceHref, location.href).href);
    await page.click(project, { button: 'middle' });
    assert.equal(page.url(), url('/', 'alpha'));
    await page.click('.workbench-item-tab:last-child .workbench-tab-target');
    await page.waitForFunction(expected => location.href === expected, {}, projectUrl);
    await page.click('.workbench-item-tab[data-current="true"] .workbench-tab-target', { button: 'middle' });
    assert.equal((await browser.pages()).length, initialPages);
  }

  stage = 'open the legacy MR URL';
  await page.goto(`${base}${reviewPath}`);
  await heading('Review alpha');
  assert.equal(page.url(), url(reviewPath, 'alpha'));
  await page.waitForSelector('.workbench-breadcrumbs a[href="/repository/77/merge-requests?account=alpha"]');
  await selectDiscussion();
  await page.locator(draft).fill('Draft for alpha');

  stage = 'switch accounts and open the second MR';
  await page.locator('header .workbench-brand').click();
  await page.locator('main .home-dashboard-account button[aria-haspopup="dialog"]').click();
  await page.locator('dialog[open] button[aria-label="beta.gitlab.test"]').click();
  await page.waitForFunction(() => location.pathname === '/' && new URLSearchParams(location.search).get('account') === 'beta');
  await page.locator('header .workbench-command').click();
  await page.locator('dialog[open] input').fill('https://beta.gitlab.test/team/demo/-/merge_requests/7');
  await page.keyboard.press('Enter');

  await heading('Review beta');
  await selectDiscussion();
  await waitDraft(draft, '');
  await page.locator(draft).fill('Draft for beta');
  assert.equal(await page.$$('.workbench-item-tab').then((tabs) => tabs.length), 2);

  stage = 'keep all tabs in the header in a narrow desktop window';
  const desktopViewport = page.viewport();
  try {
    for (const width of [390, 320]) {
      await page.setViewport({ ...desktopViewport, width, height: 760 });
      assert.equal(await page.$$eval('header .workbench-tab', tabs =>
        tabs.filter(tab => tab.getClientRects().length).length), 3);
      const layout = await activeTabLayout('Review beta');
      assert.ok(layout.titleWidth > 0 &&
        (width === 390 ? layout.titleWidth >= layout.titleTextWidth : layout.addressWidth === 0) &&
        layout.addressWidth < layout.addressTextWidth &&
        !layout.closeOverlaps &&
        layout.tooltip.startsWith('beta.gitlab.test'), `${width}px: ${JSON.stringify(layout)}`);
    }
  } finally {
    await page.setViewport(desktopViewport);
  }

  stage = 'show new commits on the background review tab';
  const alphaNotice = `${tab('Review alpha')} > .workbench-tab-notice:first-child`;
  assert.equal(await page.$(alphaNotice), null);
  alphaHead = 'new-head';
  await refreshWorkspace();
  await page.waitForSelector(alphaNotice, { visible: true });
  assert.equal(await page.$eval(alphaNotice, (dot) => dot.title), 'New commits');
  assert.equal(await page.$(`${tab('Review beta')} .workbench-tab-notice`), null);

  stage = 'navigate workspace groups, projects and tabs with the arrow keys';
  const option = (title) => `${workspacePopup} button[title^="${title}"]`;
  const betaGroup = 'team · beta.gitlab.test';
  const betaProject = 'team/demo · beta.gitlab.test';
  const waitFocus = (selector) => page.waitForFunction(
    (selector) => document.activeElement?.matches(selector), {}, selector,
  );
  await page.focus(tab('Review beta'));
  await page.hover(workspaceTrigger);
  await page.waitForSelector(workspacePopup, { visible: true });
  await waitFocus(tab('Review beta'));
  for (const [key, title] of [
    ['ArrowUp', betaProject], ['ArrowUp', betaGroup], ['ArrowLeft', betaGroup],
    ['ArrowDown', betaGroup], ['ArrowRight', betaGroup], ['ArrowRight', betaProject],
    ['ArrowRight', 'Review beta'], ['ArrowLeft', betaProject],
    ['ArrowUp', betaGroup], ['ArrowUp', 'Review alpha'],
  ]) {
    await page.keyboard.press(key);
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('title'));
    assert.ok(focused?.startsWith(title), `${key}: expected ${title}, focused ${focused}`);
    assert.equal(page.url(), url(reviewPath, 'beta'));
    if (key === 'ArrowLeft' && title === betaGroup) assert.equal(await page.$(option('Review beta')), null);
  }
  assert.equal(await page.$eval(option('Review beta'), (button) => button.getAttribute('aria-current')), 'page');
  await page.keyboard.press('Enter');
  await page.waitForSelector(workspacePopup, { hidden: true });
  await heading('Review alpha');
  assert.equal(page.url(), url(reviewPath, 'alpha'));
  assert.equal(await page.$(alphaNotice), null);
  assert.equal(await page.$$('.workbench-item-tab').then((tabs) => tabs.length), 2);

  stage = 'open the workspace picker with the keyboard and cancel a focused switch';
  await page.focus(workspaceTrigger);
  await page.keyboard.press('Enter');
  await waitFocus(option('Review alpha'));
  await page.keyboard.press('ArrowDown');
  await waitFocus(option(betaGroup));
  await page.keyboard.press('Escape');
  await page.waitForSelector(workspacePopup, { hidden: true });
  await waitFocus(workspaceTrigger);
  assert.equal(page.url(), url(reviewPath, 'alpha'));

  stage = 'switch MR tabs and use trackpad history gestures';
  await waitDraft(draft, 'Draft for alpha');
  await swipeHistory(page, -35);
  await heading('Review beta');
  await waitDraft(draft, 'Draft for beta');
  await new Promise(resolve => setTimeout(resolve, 250));
  await swipeHistory(page, 35);
  await heading('Review alpha');
  await waitDraft(draft, 'Draft for alpha');

  stage = 'preserve horizontal scrolling at the edge of a scroll area';
  await page.evaluate(() => {
    const scroller = document.createElement('div');
    scroller.id = 'gesture-scroll-fixture';
    scroller.style.cssText = 'position:fixed;left:15px;top:440px;width:200px;height:110px;z-index:999;overflow-x:auto';
    const content = document.createElement('div');
    content.style.cssText = 'width:600px;height:90px';
    scroller.append(content);
    document.body.append(scroller);
    scroller.scrollLeft = 50;
  });
  await page.mouse.move(120, 480);
  await new Promise(resolve => setTimeout(resolve, 450));
  await swipeHistory(page, -35, '#gesture-scroll-fixture');
  for (let packet = 0; packet < 4; packet++) {
    await page.mouse.wheel({ deltaX: -35 });
  }
  await page.waitForFunction(() => document.querySelector('#gesture-scroll-fixture').scrollLeft === 0);
  assert.equal(page.url(), url(reviewPath, 'alpha'));
  await page.$eval('#gesture-scroll-fixture', node => node.remove());

  stage = 'send the original MR draft';
  await page.locator('.mr-overview-content button.glass-primary').click();
  await waitDraft(draft, '');
  const draftWrites = writes.filter(({ path, comment }) =>
    !(path.endsWith('/notes') && comment.startsWith('👀\n\n<!-- githome-reviewed-files:v1\n')));
  assert.deepEqual(draftWrites.map(({ id, token, comment }) => ({ id, token, comment })), [
    { id: 'alpha', token: 'token-alpha', comment: 'Draft for alpha' },
  ]);

  stage = 'return to and reload the issue tab';
  await page.goto(url(issuePath, 'beta'));
  await heading('Issue beta');
  const issueDraft = 'main textarea';
  await page.locator(issueDraft).fill('Issue draft for beta');
  await clickTab('Review alpha');
  await heading('Review alpha');
  await clickTab('#7 · Issue beta');
  await heading('Issue beta');
  await waitDraft(issueDraft, 'Issue draft for beta');
  await page.reload();
  await heading('Issue beta');

  stage = 'restore separate pipeline filters';
  const pipelinesPath = '/repository/77/pipelines';
  const pipelineTab = (account) => page.locator(`.workbench-tab-target[title^="${account}.gitlab.test ·"][title$="Pipelines"]`);
  const status = '.pipeline-toolbar select:first-child';
  await page.goto(url(pipelinesPath, 'alpha'));
  await page.locator(status).wait();
  await page.select(status, 'failed');
  await clickTab('Review beta');
  await heading('Review beta');
  await page.locator('header .workbench-command').click();
  await page.locator('dialog[open] input').fill('https://beta.gitlab.test/team/demo');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/repository/77');
  stage = 'copy the repository GitLab link from the mobile overview';
  const repositoryViewport = page.viewport();
  try {
    await page.setViewport({ ...repositoryViewport, width: 390 });
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: async (text) => { window.copiedRepositoryLink = text; },
      });
    });
    const copyProjectLink = 'main header button[aria-label="Copy repository link"]';
    await page.waitForSelector(copyProjectLink, { visible: true });
    assert.equal(await page.$$eval(copyProjectLink, buttons => buttons.length), 1);
    assert.equal(await page.$eval(copyProjectLink, button => button.innerText), 'Copy link');
    await page.locator(copyProjectLink).click();
    await page.waitForFunction(() => window.copiedRepositoryLink === 'https://beta.gitlab.test/team/demo');
    assert.equal(page.url(), url('/repository/77', 'beta'));
  } finally {
    await page.setViewport(repositoryViewport);
  }
  stage = 'restore separate pipeline filters';
  await page.locator('.workbench-sections ::-p-aria([name="Pipelines"][role="button"])').click();
  await page.locator(status).wait();
  assert.equal(page.url(), url(pipelinesPath, 'beta'));
  assert.equal(await page.$eval(status, (select) => select.value), '');
  await page.select(status, 'running');
  await pipelineTab('alpha').click();
  await page.waitForFunction((selector) => document.querySelector(selector)?.value === 'failed', {}, status);
  await pipelineTab('beta').click();
  await page.waitForFunction((selector) => document.querySelector(selector)?.value === 'running', {}, status);

  assert.ok(await page.$(tab('Review alpha')));
  assert.ok(await page.$(tab('Review beta')));
  assert.ok(reads.some(({ id, path }) => id === 'alpha' && path.endsWith('/merge_requests/7')));
  assert.ok(reads.some(({ id, path }) => id === 'beta' && path.endsWith('/merge_requests/7')));
  assert.deepEqual(reads.filter(({ id, token }) => token !== `token-${id}`), []);

  stage = 'open a new GitLab MR from a desktop link while a GitHub PR tab is active';
  await page.goto(`${base}/forge/github/octo/demo/pull-requests/7`);
  await heading('GitHub review');
  const deliverMr = (account, iid) => page.evaluate(
    (link) => window.deliverDesktopLinks(link),
    `https://${account}.gitlab.test/team/demo/-/merge_requests/${iid}`,
  );
  await deliverMr('beta', 8);
  await heading(newReviewTitle);
  assert.equal(page.url(), url('/repository/77/merge-requests/8', 'beta'));
  stage = 'truncate the GitLab address before the tab title on desktop';
  const desktopTab = await activeTabLayout(newReviewTitle);
  assert.ok(desktopTab.titleWidth >= desktopTab.titleTextWidth &&
    desktopTab.addressWidth < desktopTab.addressTextWidth &&
    !desktopTab.closeOverlaps &&
    desktopTab.tooltip.startsWith('beta.gitlab.test'), JSON.stringify(desktopTab));
  stage = 'keep project avatars and defer offscreen files on MR tab switches';
  const avatars = await page.$$(`${tab('Review beta')} img, ${tab(newReviewTitle)} img`);
  assert.equal(avatars.length, 2);
  await clickTab('Review beta');
  await heading('Review beta');
  await clickTab(newReviewTitle);
  await heading(newReviewTitle);
  await page.waitForSelector('.git-diff article [data-diff-row-id]');
  assert.ok(await page.$('.git-diff article:last-child[data-diff-placeholder]'));
  for (const avatar of avatars) {
    assert.ok(await avatar.evaluate(img => img.isConnected && img.naturalWidth > 0));
    await avatar.dispose();
  }
  const githubTab = '.workbench-tab-target[title*="octo/demo#7"]';
  stage = 'show new commits on a GitHub tab while GitLab is active';
  const githubNotice = `${githubTab} > .workbench-tab-notice:first-child`;
  assert.equal(await page.$(githubNotice), null);
  githubPull.head.sha = 'new-github-head';
  await refreshWorkspace();
  await page.waitForSelector(githubNotice, { visible: true });
  await page.locator(githubTab).click();
  await heading('GitHub review');
  assert.equal(await page.$(githubNotice), null);

  stage = 'activate an existing GitLab MR tab from a desktop link on GitHub';
  const tabCount = await page.$$('.workbench-item-tab').then((tabs) => tabs.length);
  await deliverMr('alpha', 7);
  await heading('Review alpha');
  assert.equal(page.url(), url(reviewPath, 'alpha'));
  assert.equal(await page.$$('.workbench-item-tab').then((tabs) => tabs.length), tabCount);
  assert.ok(await page.$(githubTab));

  stage = 'navigate back from an MR through the Android bridge';
  await installAndroidBridge();
  const mrListPath = '/repository/77/merge-requests';
  await page.setViewport({ width: 390, height: 780, isMobile: true, hasTouch: true });
  await page.goto(url(mrListPath, 'alpha'));
  await page.locator('main button[aria-label="Open !7 Review alpha"]').click();
  await heading('Review alpha');

  stage = 'open the mobile file tree with a short swipe past the Android Back area';
  const drag = await createDrag();
  const files = '#mr-files-pane';
  await page.waitForSelector(files);
  await drag(84, 190, 80, 12, 160);
  await page.waitForSelector(`${files}[data-mobile-open="true"]`, { visible: true });
  await page.keyboard.press('Escape');
  await page.waitForSelector(files, { hidden: true });
  await drag(120, 190, 90, 12);
  assert.equal(await page.$eval(files, pane => pane.dataset.mobileOpen), 'false');

  await checkWorkspaceDrawer(drag);

  stage = 'pull down to refresh live MR data without navigating';
  // The toolbar can wrap between rows. Use the live layout to make sure
  // the positive gesture starts on content and the negative one on a form.
  const pull = async (dx, dy, selector = 'main .mr-review-heading') => {
    const point = await page.$eval(selector, element => {
      const { left, top, width, height } = element.getBoundingClientRect();
      const x = Math.round(left + width / 2);
      const y = Math.round(top + height / 2);
      return element.contains(document.elementFromPoint(x, y)) && { x, y };
    });
    assert.ok(point, selector);
    await drag(point.x, point.y, dx, dy);
  };
  const refreshing = page.locator('[role="status"]::-p-text(Refreshing data…)');
  const reviewReads = () => reads.filter(({ path }) => path.endsWith('/merge_requests/7')).length;
  const beforePull = reviewReads();
  await pull(0, 150, 'main [data-mr-state] input[type="checkbox"]');
  await pull(0, 40);
  await pull(125, 10);
  assert.equal(reviewReads(), beforePull);
  const refreshed = page.waitForRequest(req =>
    new URL(req.url()).pathname.endsWith('/merge_requests/7'));
  await pull(0, 150);
  await Promise.all([refreshed, refreshing.wait()]);
  assert.equal(page.url(), url(reviewPath, 'alpha'));
  await page.waitForFunction(() => !Array.from(document.querySelectorAll('[role="status"]'))
    .some(node => node.textContent.includes('Refreshing data…')));

  stage = 'scroll a review without refreshing when the gesture starts below the top';
  const afterPull = reviewReads();
  await page.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.id = 'pull-to-refresh-spacer';
    spacer.style.height = '300px';
    document.body.append(spacer);
    window.scrollTo(0, 70);
  });
  await page.waitForFunction(() => window.scrollY >= 65);
  await pull(0, 150);
  assert.equal(reviewReads(), afterPull);
  await page.$eval('#pull-to-refresh-spacer', spacer => spacer.remove());

  stage = 'navigate back from an MR through the Android bridge';
  await page.tap('footer button[aria-label="Settings"]');
  await page.waitForSelector('dialog[open]');
  await back(true, reviewPath);
  await page.waitForSelector('dialog[open]', { hidden: true });
  await back(true, mrListPath);

  await checkAndroidFileBack();

  stage = 'return to the project MR list from an Android deep link without history';
  await page.goto(url(reviewPath, 'alpha'));
  await heading('Review alpha');
  await back(false, mrListPath);

  await back(false, '/');
  await page.evaluate(() => window.sendAndroidBack(false));
  await page.waitForFunction(() => window.androidMinimized);

  stage = 'restore the open tabs and selected account on a cold Android launch';
  await page.evaluate(() => sessionStorage.setItem('test-android-only', '1'));
  await page.goto(url(reviewPath, 'beta'));
  await heading('Review beta');
  const openTabLabels = () => page.$$eval('.workbench-tab-target', tabs =>
    tabs.map(tab => tab.title));
  const savedTabs = await openTabLabels();
  assert.ok(savedTabs.length >= 3);
  await page.goto(base + '/');
  await heading('Review beta');
  assert.equal(page.url(), url(reviewPath, 'beta'));
  assert.deepEqual(await openTabLabels(), savedTabs);
  assert.match(await page.$eval('.workbench-tab-target[aria-current]',
    tab => tab.title), /Review beta/);
  assert.deepEqual(await visibleMobileTabs(), ['Review beta']);
  stage = 'filter mobile tabs by account, project and merge request number';
  await page.tap(workspaceTrigger);
  const findTab = `${workspacePopup} input[aria-label="Find a tab"]`;
  const matchingTabs = () => page.$$eval(`${workspacePopup} [data-workbench-option="tab"]`, tabs =>
    tabs.map(tab => tab.querySelector('.workspace-tree-title').textContent));
  await page.locator(findTab).fill('no such tab');
  await page.waitForSelector(`${workspacePopup} [role="status"]`, { visible: true });
  assert.deepEqual(await matchingTabs(), []);
  await page.locator(findTab).fill('ALPHA.gitlab.test team/demo !7');
  assert.deepEqual(await matchingTabs(), ['Review alpha']);
  await page.locator(`${workspacePopup} [data-workbench-option="tab"][title^="Review alpha"]`).click();
  await heading('Review alpha');
  await page.waitForSelector('footer .workbench-tab-target[title$="Review alpha"]', { visible: true });
  assert.deepEqual(await visibleMobileTabs(), ['Review alpha']);
  assert.deepEqual(await openTabLabels(), savedTabs);
  await page.tap(workspaceTrigger);
  await page.waitForSelector(findTab, { visible: true });
  assert.equal(await page.$eval(findTab, field => field.value), '');
  assert.equal((await matchingTabs()).length, savedTabs.length);
  await page.locator(findTab).fill('Review beta');
  await page.keyboard.press('Enter');
  await page.waitForSelector(workspacePopup, { hidden: true });
  await heading('Review beta');
  assert.deepEqual(await visibleMobileTabs(), ['Review beta']);

  stage = 'keep explicit launch links and respect an intentional return to Home';
  await page.goto(url(reviewPath, 'alpha'));
  await heading('Review alpha');
  await page.tap('footer .workbench-brand');
  await page.waitForFunction(() => location.pathname === '/');
  await page.goto(base + '/');
  await page.waitForSelector('footer .workbench-tab-home[aria-current]', { visible: true });
  assert.deepEqual(await visibleMobileTabs(), ['Home']);
  assert.equal(new URL(page.url()).pathname, '/');
  assert.deepEqual(await openTabLabels(), savedTabs);
  await page.evaluate(() => sessionStorage.removeItem('test-android-only'));

  stage = 'rank projects from the GitLab visit history';
  const waitProjectOrder = order => page.waitForFunction(expected =>
    Array.from(document.querySelectorAll('.home-project-row'), row => row.title).join(',') ===
      expected.map(id => `team/project-${id}`).join(','),
    {}, order);
  await page.goto(url('/', 'alpha'));
  await waitProjectOrder([78, 80, 79]);

  stage = 'rank projects by local usage when GitLab lacks visit history';
  const beforeHome = reads.length;
  await page.goto(url('/', 'beta'));
  await waitProjectOrder([80, 78, 79]);
  // The list may already have been restored from the offline cache.
  const projectListReads = () => reads.filter(({ id, path }) =>
    id === 'beta' && path.endsWith('/contributed_projects')).length;
  const initialListReads = projectListReads();
  const visit = async id => {
    await page.locator('[data-home-view=projects]').click();
    await page.locator(`.home-project-row[title="team/project-${id}"]`).click();
    await page.waitForFunction(path => location.pathname === path, {}, `/repository/${id}`);
    await heading('README.md');
    assert.deepEqual(await visibleMobileTabs(), [`Project ${id}`]);
    await page.tap('footer .workbench-brand');
    await page.waitForFunction(() => location.pathname === '/');
  };
  stage = 'reuse project details and the home project list between visits';
  await visit(79);
  await visit(79);
  await visit(78);
  await waitProjectOrder([79, 78, 80]);
  const betaProjectReads = reads.slice(beforeHome).filter(({ id }) => id === 'beta');
  assert.equal(betaProjectReads.filter(({ path }) => path === '/projects/79').length, 1);
  assert.equal(betaProjectReads.filter(({ path }) => path === '/projects/78').length, 1);
  assert.equal(projectListReads(), initialListReads);
  stage = 'restore project ranking on reload';
  await page.reload();
  await waitProjectOrder([79, 78, 80]);

  stage = 'open a GitLab blob with a short SHA and focus its highlighted line range';
  const blobLink = `https://beta.gitlab.test/team/demo/-/blob/${blobSha.slice(0, 10)}/${blobFile}`;
  const highlighted = '[data-source-linked-line]';
  await page.tap('footer .workbench-command');
  await page.locator('dialog[open] input').fill(`${blobLink}#L142-169`);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => {
    const line = document.querySelector('[data-source-line="142"]');
    const bounds = line?.getBoundingClientRect();
    return line && document.activeElement === line && bounds.top > 36 && bounds.bottom < innerHeight;
  });
  const fileQuery = new URL(page.url()).searchParams;
  assert.equal(fileQuery.get('commit'), blobSha);
  assert.equal(fileQuery.get('file'), blobFile);
  assert.deepEqual(await page.$$eval(highlighted, lines => lines.map(line => Number(line.dataset.sourceLine))),
    Array.from({ length: 28 }, (_, index) => index + 142));
  await page.reload();
  await page.waitForSelector(`${highlighted}[data-source-line="169"]`);

  stage = 'change and clear the focused source lines without switching files';
  for (const line of [38, 149, 23]) {
    await page.evaluate(link => window.deliverDesktopLinks(link), `${blobLink}#L${line}`);
    await page.waitForFunction((expected) =>
      document.activeElement?.getAttribute('data-source-line') === expected, {}, String(line));
    assert.equal(await page.$$eval(highlighted, lines => lines.length), 1);
  }
  await page.evaluate(link => window.deliverDesktopLinks(link), blobLink);
  await page.waitForFunction(() => !new URLSearchParams(location.search).has('lines') &&
    !document.querySelector('[data-source-linked-line]') &&
    Boolean(document.querySelector('[data-source-line-code="190"]')));

  stage = 'reveal a file search match covered by the mobile toolbar';
  await page.tap('main button[aria-label="Find in file"]');
  const find = 'main input[aria-label="Find in file"]';
  await page.waitForSelector(find, { visible: true });
  await page.$eval('[data-source-line-code="100"]', line => {
    const footer = document.querySelector('.workbench-footer').getBoundingClientRect();
    window.scrollBy({ top: line.getBoundingClientRect().top - footer.top, behavior: 'instant' });
  });
  await page.locator(find).fill('line100');
  await page.waitForFunction(() => {
    const [match] = CSS.highlights.get('githome-file-find-current') ?? [];
    return match?.getBoundingClientRect().bottom < document.querySelector('.workbench-footer').getBoundingClientRect().top;
  });
  await page.keyboard.press('Escape');

  stage = 'copy the file path, name, contents and links';
  await page.setViewport({ width: 1440, height: 900 });
  const permanentLink = `https://beta.gitlab.test/team/demo/-/blob/${blobSha}/${blobFile}`;
  const fileHeader = '.repository-files-viewer article > header';
  const copyMenu = `${fileHeader} summary[aria-label="Copy"]`;
  const runCopyAction = async (action) => {
    await page.locator(copyMenu).click();
    await page.locator(`${fileHeader} details[open] button::-p-text(${action})`).click();
  };
  for (const [label, expected] of [
    ['Copy path', blobFile],
    ['Copy name', 'content.tsx'],
    ['Copy contents', blobContent],
  ]) {
    await runCopyAction(label);
    assert.equal(await page.evaluate(() => window.copiedFileValue), expected);
  }
  await page.locator(`${fileHeader} button[aria-label="Copy link"]`).click();
  assert.equal(await page.evaluate(() => window.copiedFileValue), permanentLink);
  await page.locator('[aria-label="Copy link to line 3"]').click();
  assert.equal(await page.evaluate(() => window.copiedFileValue), `${permanentLink}#L3`);

  stage = 'discuss an exact source line with the local AI';
  await page.locator('[data-source-ai-line="3"]').click();
  const sourceThread = '[data-ai-diff-thread]';
  await page.locator(`${sourceThread} button[type="submit"]`).click();
  await page.locator(`${sourceThread} ::-p-text(This line exports a constant.)`).wait();
  const request = await page.evaluate(() => window.lastSourceAiTurn);
  assert.equal(request.workspace.revision, blobSha);
  assert.equal(request.workspace.credentials.token, 'token-beta');
  assert.equal(request.workspace.push, undefined);
  assert.equal(request.canEdit, undefined);
  assert.equal(request.canPublishComment, undefined);
  const aiContext = JSON.parse(request.context);
  assert.equal(aiContext.fileUrl, `${permanentLink}#L3`);
  assert.equal(aiContext.sourceExcerpt, 'export const line3 = 3;');
  assert.deepEqual(aiContext.selectedLines, ['3', '3']);

  stage = 'toggle Markdown between source and preview';
  const runFileAction = async (action) => {
    await page.locator(`${fileHeader} button[aria-label="File actions"]`).click();
    await page.locator(`.repository-file-menu button::-p-text(${action})`).click();
  };
  await page.evaluate(link => window.deliverDesktopLinks(link),
    `https://beta.gitlab.test/team/demo/-/blob/${blobSha.slice(0, 10)}/docs/guide.md`);
  await page.waitForSelector(`${fileHeader} h3 [title="docs/guide.md"]`);
  await runFileAction('Show Markdown source');
  await page.waitForSelector('[data-source-line-code="1"]::-p-text(# Guide)');
  await runFileAction('Show Markdown preview');
  assert.equal(await page.$('[data-source-line-code]'), null);

  stage = 'copy from the labeled copy menu on mobile';
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await runCopyAction('Copy path');
  assert.equal(await page.evaluate(() => window.copiedFileValue), 'docs/guide.md');
  assert.equal(await page.$eval(copyMenu, el => el.parentElement.open), false);

  stage = 'change the mobile project sidebar side and keep it after reload and rotation';
  await assertProjectSidebar(page, 'top');
  await page.tap('.workbench-sections button[title="Pipelines"]');
  await page.waitForSelector('main [aria-labelledby="pipelines-heading"]');
  await assertProjectSidebar(page, 'right');
  const settingsTrigger = '.workbench-toolbar button[aria-label="Settings"]';
  const sidebarOption = side => `dialog[open] input[type="radio"][value="${side}"]`;
  const switchSidebar = async (from, to) => {
    await page.tap(settingsTrigger);
    await page.waitForSelector(`${sidebarOption(from)}:checked`);
    await page.tap(`dialog[open] label:has(input[value="${to}"])`);
    await page.waitForSelector(`${sidebarOption(to)}:checked`);
    await assertProjectSidebar(page, to);
    await page.keyboard.press('Escape');
  };
  await switchSidebar('right', 'left');
  await page.reload();
  await assertProjectSidebar(page, 'left');
  await page.setViewport({ width: 844, height: 390, isLandscape: true, isMobile: true, hasTouch: true });
  await assertProjectSidebar(page, 'left');
  await switchSidebar('left', 'right');

  stage = 'keep the project sidebar on the left in a narrow desktop window';
  await page.setViewport({ width: 390, height: 844 });
  await page.waitForSelector('.workbench-header');
  await checkPageScroll(false);
  await assertProjectSidebar(page, 'left');
  await page.click(settingsTrigger);
  await page.waitForSelector('dialog[open] #settings-appearance');
  assert.equal(await page.$(sidebarOption('right')), null);
  assert.deepEqual(writes.filter(({ id, token }) => token !== `token-${id}`), []);
  assert.deepEqual(errors, []);

  console.log('Cross-account workspace passed, including project caching, ranking, file actions and line AI.');
} catch (error) {
  const content = await page.$eval('body', (body) => body.innerText.trim().slice(0, 1000));
  throw new Error(`Failed to ${stage} at ${page.url()}\n${content}\n${errors.join('\n')}`, { cause: error });
} finally {
  await browser.close();
}
