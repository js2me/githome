import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from './browser/mock-proxy.mjs';
import { assertProjectSidebar } from './browser/workspace/project-sidebar.mjs';

const authFor = (provider, token) => provider === 'github'
  ? `Bearer ${token}`
  : `Basic ${Buffer.from(`work@example.com:${token}`).toString('base64')}`;

const base = process.env.BASE ?? 'http://localhost:1420';
const screenshotDir = process.env.GITHOME_SCREENSHOTS;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const errors = [];
  const posted = { github: [], bitbucket: [] };
  const commentPages = { github: [], bitbucket: [] };
  const githubDescription = [
    '## Markdown overview', '',
    '**Bold description** and `inline()` with [a link](https://example.com/docs).',
    'The next line.', '',
    '- A list item',
    '- [x] Done', '',
    '| Field | Value |', '| --- | --- |', '| Query | Ready |', '',
    '```ts', 'const answer = 42;', '```', '',
    '<strong onclick="0" class="hidden">Safe markup</strong>',
  ].join('\n');
  const inlineMarkdown = '**Existing inline review**\n\n```ts\nconst inline = true;\n```';
  const githubWrites = [];
  const noteWrites = [];
  const prWrites = [];
  const ciWrites = [];
  const metadataWrites = [];
  const label = { id: 99, name: 'Ready', color: '112233' };
  let pullLabels = [];
  let reactions = [];
  let merged = false;
  const sha = 'a'.repeat(40);
  const commit = { sha, commit: { message: 'Historical commit', author: { name: 'A developer' } }, parents: [{ sha: 'b'.repeat(40) }] };
  let pullState = 'open';
  let people = [];
  let recentInline;
  const bitbucketWrites = [];
  const bitbucketInline = [];
  let viewedNote;
  let rejectThreadGraphql = false;
  const viewedWrites = [];
  const foreignNote = { id: 990, user: { login: 'other' }, body:
    '👀\n\n<!-- githome-reviewed-files:v1\n[]\n-->', created_at: '2026-01-01' };
  let resolved = false;
  page.on('pageerror', (error) => errors.push(error));

  await mockProxy(page, '*/forge-proxy/*', async (request) => {
    const url = new URL(request.url());
    const match = /^\/forge-proxy\/(github|bitbucket)(\/.*)$/.exec(url.pathname);
    if (!match) {
      await request.continue();
      return;
    }

    const [, provider, path] = match;
    const github = provider === 'github';
    const slug = github ? 'octo' : 'team';
    const auth = request.headers().authorization;
    if (![authFor(provider, `test-${provider}`), authFor(provider, `second-${provider}`)].includes(auth)) {
      errors.push(new Error(`Missing authentication for ${provider}`));
      await request.respond({ status: 401 });
      return;
    }

    const link = github
      ? 'https://github.com/octo/demo/pull/7'
      : 'https://bitbucket.org/team/demo/pull-requests/7';
    const user = github
      ? { login: slug, id: 80, name: 'GitHub Test' }
      : { nickname: slug, display_name: 'Bitbucket Test' };
    const author = { login: 'other', name: 'Other Author' };
    const pull = github
      ? {
          number: 7, title: 'Common review', html_url: link, body: githubDescription,
          state: pullState, merged, labels: pullLabels, mergeable: true, user: author, node_id: 'github-pr-node', changed_files: 1, updated_at: '2026-02-20T00:00:00Z',
          head: { ref: 'feature', sha: 'headsha', repo: { full_name: 'octo/demo' } },
          base: { ref: 'main', sha: 'basesha' },
        }
      : {
          id: 7, title: 'Common review', links: { html: { href: link } },
          description: 'Description', state: 'OPEN', author: user,
          source: { branch: { name: 'feature' }, commit: { hash: 'headsha' }, repository: { full_name: 'team/demo' } },
          destination: { branch: { name: 'main' }, commit: { hash: 'basesha' } },
        };
    const reposPath = github ? '/user/repos' : '/2.0/repositories/team';
    const pullsPath = github
      ? '/repos/octo/demo/pulls'
      : '/2.0/repositories/team/demo/pullrequests';
    const commentsPath = github
      ? '/repos/octo/demo/issues/7/comments'
      : `${pullsPath}/7/comments`;

    const makeComment = (id, body, extra = {}) =>
      github
        ? { id, body, user, created_at: '2026-01-01', ...extra }
        : { id, content: { raw: body }, user, created_on: '2026-01-01', ...extra };
    const inline = makeComment(101, 'Inline root', { inline: { path: 'src/demo.js', to: 3 } });
    const reply = makeComment(102, 'Inline reply', { parent: { id: 101 } });
    let response;
    const headers = {};
    if (path === (github ? '/user' : '/2.0/user')) response = user;
    else if (github && path === '/graphql') {
      const { query, variables } = JSON.parse(request.postData());
      const pageInfo = { endCursor: null, hasNextPage: false };
      const status = () => ({ isResolved: resolved, viewerCanResolve: !resolved, viewerCanUnresolve: resolved });
      if (query.includes('query SearchInbox')) {
        assert.match(variables.search, /is:pr is:open (?:review-requested|author):octo/);
        const mine = variables.search.includes('author:octo');
        const filtered = variables.search.includes('in:title "Inbox"');
        response = { data: { search: { pageInfo, nodes: [{
          number: 7, title: mine ? 'My pull request' : filtered ? 'Filtered inbox pull request' : 'Inbox pull request',
          isDraft: true, author, repository: { nameWithOwner: 'octo/demo' },
          headRefName: 'feature', baseRefName: 'main', updatedAt: '2026-02-20T00:00:00Z',
          reviewDecision: 'REVIEW_REQUIRED', comments: { totalCount: 2 },
        }] } } };
      } else if (query.includes('query SearchPullRequests')) {
        assert.match(variables.search, /repo:octo\/demo is:pr is:open .*in:title "Common review"/);
        response = { data: { search: { pageInfo, nodes: [{
          id: 'github-pr-node', number: 7, title: 'Common review', body: 'Description', url: link, state: 'OPEN',
          author, headRefName: 'feature', baseRefName: 'main', updatedAt: '2026-02-20T00:00:00Z',
        }] } } };
      } else if (query.includes('query ReviewThreads')) {
        response = rejectThreadGraphql ? { errors: [{ message: 'Resource not accessible by token' }] }
          : { data: { node: { reviewThreads: { pageInfo, nodes: [
              { id: 'thread-300', ...status(), comments: { nodes: [{ databaseId: 300 }] } },
            ] } } } };
      } else if (query.includes('mutation ThreadResolved')) {
        assert.equal(variables.id, 'thread-300');
        resolved = !query.includes('unresolveReviewThread');
        response = { data: { [resolved ? 'resolveReviewThread' : 'unresolveReviewThread']: { thread: status() } } };
      }
    }
    else if (github && path === '/search/code') {
      assert.match(url.searchParams.get('q'), /repo:octo\/demo in:file/);
      assert.equal(request.headers().accept, 'application/vnd.github.text-match+json');
      response = { items: [{ path: 'src/demo.js', text_matches: [{ fragment: 'export const value = 1;' }] }] };
    }
    else if (github && path === `${pullsPath}/8`) {
      response = { ...pull, number: 8, title: 'Second review', html_url: link.replace(/7$/, '8'), head: { ref: 'second' } };
    }
    else if (github && path === `${pullsPath}/8/requested_reviewers`) response = { users: [], teams: [] };
    else if (github && request.method() === 'GET' && /^\/repos\/octo\/demo\/pulls\/8\/(commits|files|comments|reviews)$/.test(path)) response = [];
    else if (github && /^\/repos\/octo\/demo\/issues\/8\/(comments|reactions)$/.test(path)) response = [];
    else if (github && path === '/search/issues') {
      response = { items: [{ number: 7, title: 'Inbox pull request', repository_url: 'https://api.github.com/repos/octo/demo' }] };
    }
    else if (github && path === '/repos/octo/demo/commits/headsha/check-runs') {
      response = { check_runs: [{ id: 901, name: 'Lint check', status: 'completed', conclusion: 'success' }] };
    }
    else if (github && path === '/repos/octo/demo/actions/runs') {
      assert.equal(url.searchParams.get('head_sha'), 'headsha');
      response = { workflow_runs: [
        { id: 902, name: 'Build workflow', status: 'completed', conclusion: 'failure', html_url: 'https://github.com/octo/demo/actions/runs/902', head_sha: 'headsha', head_branch: 'feature', run_attempt: 1 },
        { id: 903, name: 'Test workflow', status: 'in_progress', html_url: 'https://github.com/octo/demo/actions/runs/903', head_sha: 'headsha', head_branch: 'feature', run_attempt: 1 },
      ] };
    }
    else if (github && path === '/repos/octo/demo/actions/runs/902/jobs') {
      response = { jobs: [{ id: 904, name: 'Build job', status: 'completed', conclusion: 'failure', html_url: 'https://github.com/octo/demo/actions/runs/902/job/904' }] };
    }
    else if (github && path === '/repos/octo/demo/actions/runs/903/jobs') {
      response = { jobs: [{ id: 905, name: 'Test job', status: 'in_progress' }] };
    }
    else if (github && path === '/repos/octo/demo/actions/jobs/904/logs') {
      assert.equal(request.headers().accept, 'text/plain');
      await request.respond({ status: 200, contentType: 'text/plain', body: 'Build job log output' });
      return;
    }
    else if (github && path === '/repos/octo/demo/labels') response = [label];
    else if (github && path === '/repos/octo/demo/issues/7/labels' && request.method() === 'POST') {
      const { labels } = JSON.parse(request.postData());
      metadataWrites.push({ labels });
      pullLabels = [label];
      response = pullLabels;
    }
    else if (github && path === '/repos/octo/demo/issues/7/labels/Ready' && request.method() === 'DELETE') {
      metadataWrites.push('remove-label');
      pullLabels = [];
      response = pullLabels;
    }
    else if (github && path === '/repos/octo/demo/issues/7/reactions') {
      if (request.method() === 'POST') {
        const { content } = JSON.parse(request.postData());
        metadataWrites.push({ content });
        const reaction = { id: 100, user, content };
        reactions = [reaction];
        response = reaction;
      } else response = reactions;
    }
    else if (github && path === '/repos/octo/demo/issues/7/reactions/100' && request.method() === 'DELETE') {
      metadataWrites.push('remove-reaction');
      reactions = [];
      await request.respond({ status: 204 });
      return;
    }
    else if (github && path === `${pullsPath}/7/merge` && request.method() === 'PUT') {
      prWrites.push({ method: 'PUT', ...JSON.parse(request.postData()) });
      merged = true;
      pullState = 'closed';
      response = { merged: true };
    }
    else if (github && ['/repos/octo/demo/actions/runs/902/rerun', '/repos/octo/demo/actions/runs/903/cancel'].includes(path)) {
      ciWrites.push([request.method(), path.split('/').slice(-2).join('/')]);
      response = {};
    }
    else if (path === reposPath) {
      const next = github
        ? 'https://api.github.com/user/repos?page=2'
        : 'https://api.bitbucket.org/2.0/repositories/team?page=2';
      const second = url.searchParams.get('page') === '2';
      const name = second ? 'demo' : 'first';
      const repo = {
        name, full_name: `${slug}/${name}`,
        ...(github ? { id: second ? 2 : 1, full_name: second ? `${slug}/${name}` : `org/${name}`, html_url: link } : { links: { html: { href: link } } }),
      };
      if (github && !second) headers.link = `<${next}>; rel="next"`;
      response = github ? [repo] : { values: [repo], next: second ? undefined : next };
    } else if (github && path === '/repos/octo/demo') response = { default_branch: 'main', permissions: { push: true }, allow_merge_commit: true };
    else if (github && path === '/repos/octo/demo/commits') response = [
      { ...commit, sha: 'c'.repeat(40), commit: { ...commit.commit, message: 'Branch HEAD' } }, commit,
    ];
    else if (github && path === `${pullsPath}/7/commits`) response = [commit];
    else if (github && path === `/repos/octo/demo/commits/${sha}`) response = {
      ...commit, files: [{ filename: 'historical.js', status: 'modified', additions: 1, deletions: 1, patch: '@@ -1 +1 @@\n-old\n+historical' }],
    };
    else if (github && path === `${pullsPath}/7/requested_reviewers`) {
      if (request.method() !== 'GET') {
        const { reviewers } = JSON.parse(request.postData());
        prWrites.push({ method: request.method(), reviewers });
        if (request.method() === 'DELETE') people = people.filter((item) => !reviewers.includes(item.login));
        else people = reviewers.map((login) => ({ login, name: login }));
      }
      response = { users: people, teams: [] };
    }
    else if (github && path === '/repos/octo/demo/pulls/comments/301') {
      if (request.method() === 'DELETE') {
        noteWrites.push('DELETE');
        recentInline = undefined;
        await request.respond({ status: 204 });
        return;
      }
      const { body } = JSON.parse(request.postData());
      recentInline = { ...recentInline, body };
      noteWrites.push({ method: request.method(), body });
      response = recentInline;
    }
    else if (github && path === '/repos/octo/demo/branches') {
      const second = url.searchParams.get('page') === '2';
      if (!second) headers.link = '<https://api.github.com/repos/octo/demo/branches?page=2>; rel="next"';
      response = second ? [{ name: 'feature/preview', commit: { sha: 'headsha' } }] : [{ name: 'main', commit: { sha: 'basesha' } }];
    } else if (github && path.startsWith('/repos/octo/demo/branches/')) {
      const branch = decodeURIComponent(path.split('/branches/')[1]);
      response = { name: branch, commit: { sha: branch === 'main' ? 'basesha' : 'headsha' } };
    } else if (github && path.startsWith('/repos/octo/demo/git/commits/')) {
      response = { tree: { sha: path.endsWith(sha) ? 'historical-tree' : path.endsWith('basesha') ? 'base-tree' : 'head-tree' } };
    } else if (github && path.startsWith('/repos/octo/demo/git/trees/')) {
      response = { tree: path.endsWith('historical-tree') ? [
        { path: 'historical.js', sha: 'historical-blob', type: 'blob', mode: '100644' },
      ] : url.searchParams.has('recursive') ? [
        path.endsWith('base-tree')
          ? { path: 'src/demo.js', sha: 'text-blob', type: 'blob', mode: '100644', size: 23 }
          : { path: 'feature.js', sha: 'feature-blob', type: 'blob', mode: '100644', size: 25 },
      ] : path.endsWith('src-tree') ? [
        { path: 'demo.js', sha: 'text-blob', type: 'blob', mode: '100644', size: 23 },
      ] : path.endsWith('base-tree') ? [
        { path: 'src', sha: 'src-tree', type: 'tree', mode: '040000' },
      ] : [
        { path: 'feature.js', sha: 'feature-blob', type: 'blob', mode: '100644', size: 25 },
      ] };
    } else if (github && path.startsWith('/repos/octo/demo/git/blobs/')) {
      const content = path.endsWith('text-blob')
        ? `export const value = 1;\nconst longLine = '${'0123456789'.repeat(16)}';`
        : 'export const feature = 2;';
      response = { encoding: 'base64', size: content.length, content: Buffer.from(content).toString('base64') };
    } else if (github && path === `${pullsPath}/7/files`) {
      response = [{ filename: 'src/demo.js', status: 'modified', additions: 1, deletions: 1,
        patch: '@@ -1 +1 @@\n-export const value = 1;\n+export const value = 2;' }];
    } else if (github && path === `${pullsPath}/7/comments`) {
      if (request.method() === 'POST') {
        const payload = JSON.parse(request.postData());
        githubWrites.push(payload);
        recentInline = makeComment(301, payload.body, { path: payload.path, side: payload.side, line: payload.line });
        response = recentInline;
      } else response = [makeComment(300, inlineMarkdown, { path: 'src/demo.js', side: 'RIGHT', line: 1 })];
    } else if (github && path === `${pullsPath}/7/comments/300/replies`) {
      const payload = JSON.parse(request.postData());
      githubWrites.push(payload);
      response = makeComment(302, payload.body, { in_reply_to_id: 300, path: 'src/demo.js' });
    } else if (github && path === `${pullsPath}/7/reviews`) {
      if (request.method() === 'POST') {
        const payload = JSON.parse(request.postData());
        githubWrites.push(payload);
        response = { id: 401, user, state: 'APPROVED', body: payload.body };
      } else response = [];
    } else if (!github && path === '/2.0/repositories/team/demo/diff/headsha..basesha') {
      assert.equal(url.searchParams.get('topic'), 'true');
      assert.equal(request.headers().accept, 'text/plain');
      await request.respond({
        status: 200,
        contentType: 'text/plain',
        body: [
          'diff --git a/src/demo.js b/src/demo.js',
          '--- a/src/demo.js', '+++ b/src/demo.js', '@@ -1,3 +1,3 @@',
          ' // One', ' // Two', '-export const value = 1;', '+export const value = 2;', '',
        ].join('\n'),
      });
      return;
    } else if (path === pullsPath) response = github ? [pull] : { values: [pull] };
    else if (path === `${pullsPath}/7`) {
      if (github && request.method() === 'PATCH') {
        const { state } = JSON.parse(request.postData());
        pullState = state;
        prWrites.push({ method: 'PATCH', state });
      }
      response = github ? { ...pull, state: pullState } : pull;
    }
    else if (!github && path === `${commentsPath}/101`) response = inline;
    else if (!github && path === `${commentsPath}/102`) response = reply;
    else if (github && path === '/repos/octo/demo/issues/comments/900' && request.method() === 'PATCH') {
      const { body } = JSON.parse(request.postData());
      viewedWrites.push('PATCH');
      viewedNote = { ...viewedNote, body, updated_at: '2026-01-02' };
      response = viewedNote;
    }
    else if (path === commentsPath) {
      if (request.method() === 'POST') {
        const payload = JSON.parse(request.postData());
        const body = github ? payload.body : payload.content.raw;
        if (!github && (payload.inline || payload.parent)) {
          bitbucketWrites.push(payload);
          response = makeComment(500 + bitbucketInline.length, body, {
            inline: payload.inline, parent: payload.parent,
          });
          bitbucketInline.push(response);
        } else if (github && body.startsWith('👀\n\n<!-- githome-reviewed-files:v1\n')) {
          viewedWrites.push('POST');
          viewedNote = makeComment(900, body);
          response = viewedNote;
        } else {
          response = makeComment(201 + posted[provider].length, body);
          posted[provider].push(response);
        }
      } else if (!github && url.searchParams.get('pagelen') === '100') {
        const second = url.searchParams.get('page') === '2';
        response = second
          ? { values: [makeComment(103, 'Nested inline reply', { parent: { id: 102 } }), ...bitbucketInline] }
          : { values: [inline, reply], next: `https://api.bitbucket.org${commentsPath}?pagelen=100&page=2` };
      } else if (github && url.searchParams.get('per_page') === '100') {
        const second = url.searchParams.get('page') === '2';
        if (!second) headers.link = `<https://api.github.com${commentsPath}?per_page=100&page=2>; rel="next"`;
        response = second && viewedNote ? [viewedNote, foreignNote] : [foreignNote];
      } else {
        const second = url.searchParams.get('page') === '2';
        commentPages[provider].push(second ? 2 : 1);
        const origin = github ? 'https://api.github.com' : 'https://api.bitbucket.org';
        const next = `${origin}${commentsPath}?page=2`;
        const values = second
          ? [
              makeComment(40, 'Second page comment'),
              ...(github ? [] : [makeComment(103, 'Nested inline reply', { parent: { id: 102 } })]),
              ...posted[provider],
            ]
          : [
              ...Array.from({ length: github ? 30 : 28 }, (_, i) => makeComment(i + 1, `Existing comment ${i + 1}`)),
              ...(github ? [] : [inline, reply]),
            ];
        if (github && !second) headers.link = `<${next}>; rel="next"`;
        response = github ? values : { values, next: second ? undefined : next };
      }
    }
    if (response === undefined) errors.push(new Error(`Unexpected endpoint ${path}`));
    await request.respond({
      status: response === undefined ? 404 : 200,
      contentType: 'application/json',
      body: JSON.stringify(response ?? {}),
      headers,
    });
  });

  await page.goto(base);
  const picker = 'main button[aria-haspopup="dialog"][aria-label^="Switch account"]';
  const dialog = '#settings-accounts';
  const byText = (xpath, text) =>
    page.locator(`::-p-xpath(${xpath}[normalize-space(.)=${JSON.stringify(text)}])`);
  async function checkGithubPalette() {
    await page.waitForSelector('.workbench-tabs .workbench-tab-target[aria-current="page"]');
    await page.locator('.workbench-tab-home').click();
    await page.keyboard.down('Control');
    await page.keyboard.press('KeyK');
    await page.keyboard.up('Control');
    const palette = '.command-palette[open]';
    await page.waitForSelector(palette + ' [role="option"][aria-selected="true"]');
    assert.equal(await page.$(palette + ' [role="radiogroup"]'), null);
    assert.match(await page.$eval(palette + ' [role="option"][aria-selected="true"]', row => row.textContent), /Common review/);
    await page.keyboard.type('Common review');
    await page.keyboard.press('ArrowDown');
    assert.match(await page.$eval(palette + ' [role="option"][aria-selected="true"]', row => row.id), /recent/);
    await page.keyboard.press('Enter');
    await page.waitForSelector(palette, { hidden: true });
    assert.match(new URL(page.url()).pathname, /pull-requests\/7$/);
    console.log('✓ GitHub Ctrl+K finds recent PRs and reopens the selected PR with Enter');
    const reviewUrl = page.url();
    await page.locator('header .workbench-command').click();
    await page.locator(`${palette} [role="radio"]::-p-text(Contents)`).click();
    await page.locator(`${palette} input`).fill('value');
    await page.locator(`${palette} [role="option"]::-p-text(src/demo.js)`).click();
    const fileFind = 'main article input[aria-label="Find in file"]';
    await page.waitForSelector(fileFind, { visible: true });
    assert.equal(await page.$eval(fileFind, input => input.value), 'value');
    assert.equal(new URL(page.url()).searchParams.get('file'), 'src/demo.js');
    await page.goto(reviewUrl);
    await byText('//main//h1', 'Common review').wait();
    console.log('✓ GitHub PR palette searches its repository and highlights the matching text');

  }

  for (const [provider, account, slug] of [
    ['github', 'GitHub Test', 'octo'],
    ['bitbucket', 'Bitbucket Test', 'team'],
  ]) {
    await page.locator('header button[aria-label="Settings"]').click();
    await byText('//dialog[@open]//nav//button', 'Accounts').click();
    if (provider === 'bitbucket') {
      await byText('//*[@id="settings-accounts"]//button', 'New connection').click();
    }
    await page.select(`${dialog} select`, provider);
    if (provider === 'bitbucket') {
      await page.type(`${dialog} input[type="email"]`, 'work@example.com');
      await page.type(`${dialog} input[type="text"]`, slug);
    }
    await page.type(`${dialog} input[type="password"]`, `test-${provider}`);
    await page.locator(`${dialog} button[type="submit"]`).click();
    await page.waitForFunction(
      (selector, account) => document.querySelector(selector)?.textContent.includes(account),
      {},
      picker,
      account,
    );
    if (provider === 'github') {
      const home = 'main .home-dashboard';
      const reviews = `${home} .home-review`;
      const repoFilter = page.locator(`${home} input[aria-label="Filter loaded repositories"]`);
      const command = page.locator(`${home} input[aria-label^="GitHub link"]`);
      await byText('//main//span', 'Inbox pull request').wait();
      await page.locator(`${reviews} .home-request-meta::-p-text(feature → main)`).wait();
      await page.locator(`${reviews} .home-request-statuses::-p-text(Awaiting review)`).wait();
      await byText('//main//button', 'Mine').click();
      await byText('//main//span', 'My pull request').wait();
      await page.reload();
      await byText('//main//button[@aria-pressed="true"]', 'Mine').wait();
      await byText('//main//span', 'My pull request').wait();
      await byText('//main//button', 'For my review').click();
      await page.reload();
      await byText('//main//button[@aria-pressed="true"]', 'For my review').wait();
      await byText('//main//span', 'Inbox pull request').wait();
      await command.fill('Inbox');
      await page.locator(`${home} .home-command button[type="submit"]`).click();
      await byText('//main//span', 'Filtered inbox pull request').wait();
      await command.click();
      await page.keyboard.down('Control');
      await page.keyboard.press('a');
      await page.keyboard.up('Control');
      await page.keyboard.press('Backspace');
      await byText('//main//span', 'Inbox pull request').wait();
      await page.keyboard.down('Control');
      await page.keyboard.press('k');
      await page.keyboard.up('Control');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label')?.startsWith('GitHub link'));
      await page.keyboard.press('Escape');

      await page.waitForSelector(`${home} .home-project-row[title="octo/demo"]`);
      assert.equal(await page.$eval(`${home} .home-dashboard-grid`, (grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length), 2);
      if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/github-home-desktop.png` });
      await page.setViewport({ width: 390, height: 844 });
      assert.equal(await page.$eval(`${home} .home-dashboard-grid`, (grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length), 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.setViewport({ width: 1440, height: 900 });

      await page.select(`${home} .home-project-category`, 'personal');
      assert.equal(await page.$(`${home} .home-project-row[title="org/first"]`), null);
      await repoFilter.fill('missing');
      await byText('//main//p', 'No loaded repositories match the filter.').wait();
      await repoFilter.fill('octo/demo');
      await page.locator(`${home} button[aria-label="Files in octo/demo"]`).click();
      await byText('//main//button', 'src').wait();
      await page.locator('.workbench-tab-home').click();
      await page.locator(`${home} button[aria-label="Pull requests for octo/demo"]`).click();
      await page.locator('main button[aria-label="#7 Common review"]').wait();
      if (process.env.GITHOME_GITHUB_PALETTE === '1') {
        await page.locator('main button[aria-label="#7 Common review"]').click();
        await checkGithubPalette();
        assert.deepEqual(errors, []);
        await browser.close();
        process.exit(0);
      }
      console.log('✓ GitHub home: adaptive layout, inbox scopes and search, repository pagination and actions');
    } else {
      await byText('//main//button', 'Load more').click();
      await byText('//main//button', `${slug}/demo`).click();
    }
    if (provider === 'github') {
      const filesTree = 'main .repository-files-tree';
      const palette = 'dialog.command-palette[open]';
      const searchRepository = async (scope, value, match) => {
        await page.locator('.workbench-toolbar .workbench-command').click();
        await page.locator(`${palette} [role="radio"]::-p-text(${scope})`).click();
        await page.locator(`${palette} input`).fill(value);
        await page.locator(`${palette} [role="option"]::-p-text(${match})`).click();
      };
      await byText('//nav[contains(@class,"workbench-sections")]//button', 'Files').click();
      await page.waitForSelector(filesTree);
      await byText('//main//button', 'src').click();
      await byText('//main//button', 'demo.js').click();
      await byText('//main//code[@data-source-line-code]', 'export const value = 1;').wait();
      assert.equal(new URL(page.url()).searchParams.get('file'), 'src/demo.js');
      assert.equal(await page.$eval(`${filesTree} button[aria-current="true"]`, (button) => button.textContent.trim()), 'demo.js');

      // URLs created by the former GitHub-only page used a separate directory parameter.
      const legacyUrl = new URL(page.url());
      legacyUrl.searchParams.set('dir', 'src');
      legacyUrl.searchParams.set('file', 'demo.js');
      await page.goto(legacyUrl.href);
      await byText('//main//code[@data-source-line-code]', 'export const value = 1;').wait();
      await byText('//main//button', 'main').click();
      await page.locator('button[role="option"]::-p-text(feature/preview)').click();
      await byText('//main//button', 'feature.js').click();
      await byText('//main//code[@data-source-line-code]', 'export const feature = 2;').wait();
      assert.equal(new URL(page.url()).searchParams.has('dir'), false);

      await page.reload();
      await byText('//main//code[@data-source-line-code]', 'export const feature = 2;').wait();
      await searchRepository('Files', 'feature', 'feature.js');
      await byText('//main//code[@data-source-line-code]', 'export const feature = 2;').wait();

      assert.equal(await page.$eval('main a[title="' + 'c'.repeat(40) + '"]',
        (link) => new URL(link.href).searchParams.get('commit')), 'c'.repeat(40));
      await page.locator('main button[aria-haspopup="listbox"]::-p-text(Commit)').click();
      await page.locator('button[role="option"]::-p-text(Historical commit)').click();
      await page.waitForFunction((selected) => new URLSearchParams(location.search).get('commit') === selected, {}, sha);

      await searchRepository('Contents', 'value', 'src/demo.js');
      await byText('//main//code[@data-source-line-code]', 'export const value = 1;').wait();
      assert.equal(new URL(page.url()).searchParams.has('commit'), false);
      assert.equal(new URL(page.url()).searchParams.get('branch'), 'main');
      const pathsUrl = new URL(page.url());
      pathsUrl.searchParams.delete('file');
      await page.goto(pathsUrl.href);
      await page.waitForSelector(`${filesTree} button[aria-expanded="false"]`);
      await searchRepository('Files', 'demo', 'src/demo.js');
      await byText('//main//code[@data-source-line-code]', 'export const value = 1;').wait();
      await page.waitForSelector(`${filesTree} button[aria-expanded="true"]`);

      pathsUrl.searchParams.set('file', 'src/demo.js');
      pathsUrl.searchParams.set('lines', 'L1');
      await page.setViewport({ width: 320, height: 700, isMobile: true, hasTouch: true });
      await page.goto(pathsUrl.href);
      await page.waitForSelector('main [data-source-linked-line="true"]', { visible: true });
      const backToFiles = 'main button[aria-label="Back to file list"]';
      const findInFile = 'main button[aria-label="Find in file"]';
      const fileMenu = 'main button[aria-label="File actions"]';
      const copyMenu = 'main summary[aria-label="Copy"]';
      await page.waitForSelector(filesTree, { hidden: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      for (const control of [backToFiles, findInFile, copyMenu, fileMenu]) {
        assert.equal(await page.$eval(control, element => {
          const { width, height } = element.getBoundingClientRect();
          return width >= 44 && height >= 44;
        }), true);
      }
      const menuHit = await page.$eval(fileMenu, menu => {
        const { left, top, height } = menu.getBoundingClientRect();
        return { x: left + 2, y: top + height / 2 };
      });
      await page.touchscreen.tap(menuHit.x, menuHit.y);
      await page.waitForSelector('.repository-file-menu[aria-label="File actions"]', { visible: true });
      assert.equal(await page.$('.repository-file-menu button'), null);
      await page.keyboard.press('Escape');
      await page.tap(copyMenu);
      await page.waitForSelector('main details[open] summary[aria-label="Copy"]');
      await page.keyboard.press('Escape');
      assert.equal(await page.$eval('main [data-source-line-code="2"]', (code) => {
        const scroller = code.closest('.overflow-auto');
        scroller.scrollLeft = 100;
        return scroller.scrollLeft > 0;
      }), true);
      await page.locator(backToFiles).click();
      await page.waitForSelector(`${filesTree} button[aria-expanded="true"]`, { visible: true });
      await searchRepository('Files', 'demo', 'src/demo.js');
      await page.waitForSelector(backToFiles, { visible: true });
      await page.waitForSelector(filesTree, { hidden: true });
      await page.locator(findInFile).click();
      await page.waitForSelector('main input[aria-label="Find in file"]', { visible: true });
      await assertProjectSidebar(page, 'top');
      console.log('✓ GitHub Files: shared tree, branch and commit pickers, remote search and deep links');
      await byText('//nav[contains(@class,"workbench-sections")]//button', 'Pull requests').click();
      await page.waitForSelector('main input[name="q"]');
      await assertProjectSidebar(page, 'right');
      await page.setViewport({ width: 1440, height: 900 });
      await assertProjectSidebar(page, 'left');
      const search = page.locator('main input[name="q"]');
      await search.fill('Common review');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => new URLSearchParams(location.search).get('q') === 'Common review');
      await page.locator('main button[aria-label="#7 Common review"]').wait();
      await page.locator('main button[aria-label="Clear search"]').click();
    }
    const requestTitle = provider === 'github' ? 'Common review' : '#7 Common review';
    const section = (title) => page.locator(`.mr-overview-segments button::-p-text(${title})`);
    const openGithub = async (link) => {
      await page.locator('header .workbench-command').click();
      await page.locator('dialog[open] input[aria-label^="GitHub link"]').fill(link);
      await page.keyboard.press('Enter');
    };
    const row = provider === 'github'
      ? page.locator('main button[aria-label="#7 Common review"]')
      : byText('//main//button', '#7 Common review');
    await row.click();
    await byText('//main//h1', requestTitle).wait();
    assert.match(new URL(page.url()).pathname, new RegExp(`/forge/[^/]+/${slug}/demo/pull-requests/7$`));
    if (provider === 'github') {
      await page.waitForSelector('.workbench-tabs .workbench-tab-target[aria-current="page"]');
      await page.waitForSelector('main .mr-overview-workspace .mr-files-sidebar .changes-file-tree');
      await checkGithubPalette();
      await page.waitForSelector('main .mr-overview-workspace .mr-context-panel');
      await page.waitForSelector('main .mr-overview-workspace .mr-overview-changes .git-diff');
      const desktop = page.viewport();
      await page.setViewport({ width: 900, height: 390, isMobile: true, hasTouch: true, isLandscape: true });
      await page.waitForSelector('.git-diff-file-header');
      await page.evaluate(() => {
        document.documentElement.style.setProperty('--safe-area-inset-left', '40px');
        document.documentElement.style.setProperty('--safe-area-inset-right', '16px');
        document.documentElement.style.setProperty('--safe-area-inset-top', '24px');
        document.documentElement.style.setProperty('--safe-area-inset-bottom', '12px');
      });
      await page.$eval('.git-diff-file-header', (header) => header.click());
      await page.waitForSelector('.git-diff-file[data-diff-active]');
      assert.equal(await page.evaluate(() => {
        const footer = document.querySelector('.workbench-footer').getBoundingClientRect();
        const toolbar = document.querySelector('.workbench-toolbar').getBoundingClientRect();
        const diff = document.querySelector('.git-diff-file[data-diff-active]');
        const bounds = diff.getBoundingClientRect();
        return footer.left === 0 && footer.right === innerWidth && footer.bottom === innerHeight &&
          toolbar.left === 40 && toolbar.right === innerWidth - 16 && toolbar.bottom === innerHeight &&
          document.querySelector('.workbench-picker-button').getBoundingClientRect().bottom === innerHeight - 12 &&
          document.querySelector('.workbench-body').getBoundingClientRect().top + scrollY === 24 &&
          bounds.left >= 40 && bounds.right <= innerWidth - 16 &&
          getComputedStyle(diff).boxShadow === 'none' &&
          getComputedStyle(document.querySelector('.mr-mobile-files')).display === 'flex' &&
          getComputedStyle(document.querySelector('.workbench-command kbd')).display === 'none' &&
          document.documentElement.scrollWidth === innerWidth;
      }), true, 'landscape review fits inside the cutout without framing the diff');
      await page.setViewport(desktop);
      assert.equal(await page.$eval('main', (main) => getComputedStyle(main).padding), '0px');
      assert.equal(await page.$('main input[aria-label^="GitHub link"]'), null);
      await byText('//main//h2', 'Markdown overview').wait();
      if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/github-review-desktop.png` });
      await byText('//main//strong', 'Bold description').wait();
      await byText('//main//code', 'inline()').wait();
      await byText('//main//pre/code', 'const answer = 42;').wait();
      await page.waitForSelector('main .portable-markdown p > br');
      await page.waitForSelector('main .portable-markdown pre[data-shiki-enhanced="true"]');
      await byText('//main//td', 'Ready').wait();
      await page.waitForSelector('main .portable-markdown input[type="checkbox"]:checked:disabled');
      assert.equal(await page.$eval('main .portable-markdown a', (anchor) => anchor.href), 'https://example.com/docs');
      assert.equal(await page.$eval('main .portable-markdown strong:last-child', (node) =>
        node.closest('.portable-markdown')?.querySelector('[onclick], .hidden') === null,
      ), true);
    }
    if (provider === 'github') {
      await section('Discussion').click();
      const draft = page.locator('main .mr-overview-content textarea');
      await draft.fill('A draft for PR #7');
      await openGithub('octo/demo#8');
      await byText('//main//h1', 'Second review').wait();
      assert.equal(await page.$$eval('.workbench-tabs .workbench-item-tab', (tabs) => tabs.length), 3);
      await page.waitForSelector('.workbench-tab-target[title="octo/demo · Files"]:not([aria-current])');
      assert.equal(await page.$('.mr-overview-content textarea'), null);
      await page.keyboard.down('Control');
      await page.keyboard.down('Shift');
      await page.keyboard.press('Tab');
      await page.keyboard.up('Shift');
      await page.keyboard.up('Control');
      await byText('//main//h1', requestTitle).wait();
      assert.equal(await page.$eval('.workbench-tab-target[title^="octo/demo#7"]',
        tab => document.activeElement === tab), true);
      assert.equal(await draft.map((textarea) => textarea.value).wait(), 'A draft for PR #7');
      await page.keyboard.down('Control');
      await page.keyboard.press('Tab');
      await page.keyboard.up('Control');
      await byText('//main//h1', 'Second review').wait();
      await page.keyboard.down('Control');
      await page.keyboard.press('F4');
      await page.keyboard.up('Control');
      await byText('//main//h1', requestTitle).wait();
      assert.equal(await page.$('.workbench-tab-target[title^="octo/demo#8"]'), null);
      assert.equal(await page.$eval('.mr-overview-segments [aria-pressed="true"]', (button) => button.textContent.trim()), 'Discussion');
      await page.locator('.workbench-picker-button').click();
      await page.waitForSelector('.workbench-picker nav');
      await page.keyboard.press('Escape');
    }
    const message = `Comment for ${provider}`;
    await byText('//main//li//p', 'Existing comment 1').wait();
    const pagesBeforeComment = commentPages[provider].length;
    await page.locator('::-p-xpath(//main//form[.//button[normalize-space(.)="Post comment"]]//textarea)').fill(`**${message}**`);
    await byText('//main//button', 'Post comment').click();
    await byText('//main//li//strong', message).wait();
    assert.equal(posted[provider][0].body ?? posted[provider][0].content.raw, `**${message}**`);
    assert.deepEqual(commentPages[provider], Array(pagesBeforeComment).fill(1));
    assert.equal(posted[provider].length, 1);

    await byText('//main//button', 'Load more').click();
    await byText('//main//li//p', 'Second page comment').wait();
    const bodies = await page.$$eval('main li p', (nodes) => nodes.map((node) => node.textContent));
    assert.equal(bodies.filter((body) => body === message).length, 1);
    assert.equal(bodies.some((body) => /inline (root|reply)/i.test(body)), false);

    if (provider === 'github') {
      await section('Commits').click();
      await byText('//main//div[contains(@class,"mr-overview-content")]//span', 'Historical commit').click();
      await page.waitForSelector('main .changes-file-tree button[title="historical.js"]');
      assert.equal(new URL(page.url()).searchParams.get('commit'), sha);
      assert.equal(await page.$('main .git-diff button[title="Add a comment"]'), null);
      assert.equal(await page.$eval('main .git-diff a[href*="view=files"]', (link) => new URL(link.href).searchParams.get('commit')), sha);
      const reviewUrl = page.url();
      const commitLink = `main a[aria-label="Files · ${sha.slice(0, 12)}"]`;
      const href = await page.$eval(commitLink, (link) => {
        link.scrollIntoView({ block: 'center', behavior: 'instant' });
        return link.href;
      });
      assert.match(new URL(href).pathname, /\/octo\/demo$/);
      await page.click(commitLink);
      await page.waitForFunction(() => location.pathname.endsWith('/octo/demo'), { timeout: 5000 });
      const commitFiles = new URL(page.url());
      assert.match(commitFiles.pathname, /\/octo\/demo$/);
      assert.equal(commitFiles.searchParams.get('view'), 'files');
      assert.equal(commitFiles.searchParams.get('commit'), sha);
      await page.waitForSelector('main .repository-files-tree');
      await byText('//main//button', 'historical.js').setTimeout(5000).wait();
      await page.goto(reviewUrl);
      await page.locator('main .mr-commit-picker summary').click();
      await byText('//main//*[contains(@class,"mr-commit-picker")]//details//button', 'All changes').click();
      await byText('//main//strong', 'Existing inline review').wait();
      await byText('//main//pre/code', 'const inline = true;').wait();
      await page.waitForSelector('.git-diff-line--has-visible-thread .git-diff-code--added');
      await page.hover("main .git-diff-code--added");
      await page.locator('main [data-diff-row-id]:has(.git-diff-code--added) button[title="Add a comment"]').click();
      await page.locator('main textarea[placeholder="Write a comment…"]').fill('**New inline review**');
      await byText('//main//button', 'Comment').click();
      await byText('//main//strong', 'New inline review').wait();
      await page.locator('::-p-xpath(//strong[normalize-space(.)="New inline review"]/ancestor::article[1]//button[@title="Edit"])').click();
      await page.locator('main .git-diff textarea').fill('Edited inline');
      await byText('//main//button', 'Save').click();
      await byText('//main//p', 'Edited inline').wait();
      page.once('dialog', (dialog) => void dialog.accept());
      await page.locator('::-p-xpath(//p[normalize-space(.)="Edited inline"]/ancestor::article[1]//button[@title="Delete"])').click();
      await page.waitForFunction(() => !document.querySelector('.git-diff').textContent.includes('Edited inline'));
      assert.deepEqual(noteWrites, [{ method: 'PATCH', body: 'Edited inline' }, 'DELETE']);

      await byText('//main//button', 'Reply').click();
      await page.locator('main textarea[placeholder="Write a reply…"]').fill('*Thread response*');
      await page.locator('::-p-xpath(//textarea[@placeholder="Write a reply…"]/ancestor::div[.//button[normalize-space(.)="Reply"]][1]//button[normalize-space(.)="Reply"])').click();
      await byText('//main//em', 'Thread response').wait();
      await byText('//main//button', 'Collapse thread').click();
      const collapsedMarker = '.git-diff-line-thread-avatars button[aria-label^="Expand thread"]';
      await page.waitForSelector(collapsedMarker);
      assert.equal(resolved, false);
      assert.equal(await page.$('.git-diff-discussion'), null);
      await page.locator(collapsedMarker).click();
      await byText('//main//em', 'Thread response').wait();
      await byText('//main//button', 'Resolve thread').click();
      const resolvedRow = '.git-diff-line--has-thread:not(.git-diff-line--has-visible-thread)';
      const resolvedMarker = `${resolvedRow} .git-diff-line-thread-avatars button`;
      await page.waitForSelector(resolvedMarker);
      assert.equal(resolved, true);
      assert.notEqual(
        await page.$eval(`${resolvedRow} .git-diff-code--added`, (code) =>
          getComputedStyle(code).backgroundImage),
        'none',
      );

      await page.hover(resolvedMarker);
      await page.waitForSelector('.git-diff-thread-tooltip');
      for (const theme of ['dark', 'light']) {
        await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
        await page.waitForFunction((dark) => document.documentElement.classList.contains('dark') === dark, {}, theme === 'dark');
        const tooltip = await page.$eval('.git-diff-thread-tooltip', (element) => {
          const { color, backgroundColor } = getComputedStyle(element);
          const luminance = (rgb) => rgb.match(/\d+/g).reduce((sum, channel, index) => {
            const s = Number(channel) / 255;
            return sum + [0.2126, 0.7152, 0.0722][index] *
              (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
          }, 0);
          const [low, high] = [luminance(color), luminance(backgroundColor)].sort((a, b) => a - b);
          const { left, right } = element.getBoundingClientRect();
          return {
            contrast: (high + 0.05) / (low + 0.05),
            fitsViewport: left >= 0 && right <= innerWidth,
            text: element.textContent,
          };
        });
        assert.ok(tooltip.contrast >= 4.5, `Tooltip contrast in ${theme}: ${tooltip.contrast}`);
        assert.equal(tooltip.fitsViewport, true);
        assert.match(tooltip.text, /Existing inline review/);
      }
      await page.locator(resolvedMarker).click();
      await byText('//main//strong', 'Existing inline review').wait();
      await byText('//main//button', 'Collapse thread').click();
      await page.waitForSelector(resolvedMarker);
      await page.locator('main button[aria-label="Mark as viewed"]').click();
      await page.waitForSelector('main [data-diff-reviewed]');
      await page.waitForSelector('main button[aria-label="Unmark as viewed"]:not([aria-busy="true"])');
      assert.deepEqual(viewedWrites, ['POST']);
      assert.match(viewedNote.body, /"path":"src\/demo.js"/);
      await page.locator('::-p-xpath(//main//form[.//button[normalize-space(.)="Approve"]]//textarea)').fill('**Review summary**');
      await byText('//main//button', 'Approve').click();
      await page.waitForSelector('main .mr-review[data-tone="success"]');
      await byText('//main//span', '· Approved').wait();
      await byText('//main//strong', 'Review summary').wait();
      assert.deepEqual(githubWrites, [
        { body: '**New inline review**', path: 'src/demo.js', commit_id: 'headsha', side: 'RIGHT', line: 1 },
        { body: '*Thread response*' },
        { event: 'APPROVE', commit_id: 'headsha', body: '**Review summary**' },
      ]);
    }
    if (provider === 'bitbucket') {
      await byText('//main//button', 'Changes').click();
      await page.locator('main .changes-file-tree button[title="src/demo.js"]').click();
      await page.waitForSelector('main .git-diff article[data-diff-auto-reviewable="false"]');
      await byText('//main//div[contains(@class,"portable-markdown")]//p', 'Inline root').wait();
      await byText('//main//div[contains(@class,"portable-markdown")]//p', 'Nested inline reply').wait();
      await page.hover('main .git-diff-code--added');
      await page.locator('main [data-diff-row-id]:has(.git-diff-code--added) button[title="Add a comment"]').click();
      await page.locator('main textarea[placeholder="Write a comment…"]').fill('**Bitbucket inline**');
      await byText('//main//button', 'Comment').click();
      await byText('//main//strong', 'Bitbucket inline').wait();
      await byText('//main//button', 'Reply').click();
      await page.locator('main textarea[placeholder="Write a reply…"]').fill('*Bitbucket reply*');
      await page.locator('::-p-xpath(//textarea[@placeholder="Write a reply…"]/ancestor::div[.//button[normalize-space(.)="Reply"]][1]//button[normalize-space(.)="Reply"])').click();
      await byText('//main//em', 'Bitbucket reply').wait();
      assert.deepEqual(bitbucketWrites, [
        { content: { raw: '**Bitbucket inline**' }, inline: { path: 'src/demo.js', to: 3 } },
        { content: { raw: '*Bitbucket reply*' }, parent: { id: 101 } },
      ]);
    }
    rejectThreadGraphql = true;
    await page.reload();
    await byText('//main//h1', requestTitle).wait();
    if (provider === 'github') {
      await byText('//main//p', 'GitHub thread resolution is unavailable.').wait();
      await page.waitForSelector('main [data-diff-reviewed]');
      await section('Discussion').click();
      await byText('//main//li//p', '👀').wait();
      assert.equal(await page.locator('main').map((main) =>
        main.textContent.includes('githome-reviewed-files:v1'),
      ).wait(), false);
      await byText('//main//summary//span', 'Viewed files').click();
      await page.locator('main button[aria-label="Unmark as viewed"]').click();
      await page.waitForSelector('main button[aria-label="Mark as viewed"]:not([aria-busy="true"])');
      assert.deepEqual(viewedWrites, ['POST', 'PATCH']);
      assert.equal(viewedNote.body, '👀\n\n<!-- githome-reviewed-files:v1\n[]\n-->');

      const toggle = '.changes-file-tree__header [role="switch"][aria-label="Automatically mark files as viewed"]';
      const card = 'main .git-diff article';
      await page.setViewport({ width: 1000, height: 480 });
      await page.waitForSelector(`${toggle}[aria-checked="false"]`);
      await page.locator(toggle).click();
      await page.waitForSelector(`${toggle}[aria-checked="true"]`);
      await section('Description').click();
      await page.waitForSelector(`${toggle}[aria-checked="true"]`);
      await section('Discussion').click();
      await page.waitForSelector(`${toggle}[aria-checked="true"]`);
      await page.waitForSelector(`${card}[data-diff-auto-reviewable="true"]`);

      await page.bringToFront();
      await page.$eval(`${card} [data-diff-review-unit]`, row => {
        row.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      await page.waitForSelector(`${card}[data-diff-reviewed] button[aria-label="Unmark as viewed"]:not([aria-busy])`, { visible: true });
      assert.equal(await page.$(`${card} .git-diff-body-scroll`) !== null, true);
      assert.equal(await page.$('main [data-diff-reviewed-stack]'), null);
      assert.deepEqual(viewedWrites, ['POST', 'PATCH', 'PATCH']);
      assert.match(viewedNote.body, /"path":"src\/demo.js"/);
      await section('Description').click();
      await section('Discussion').click();
      await page.waitForSelector(`${card}[data-diff-reviewed] .git-diff-body-scroll`, { visible: true });
      assert.equal(await page.$('main [data-diff-reviewed-stack]'), null);

      await page.reload();
      await page.waitForSelector(`${toggle}[aria-checked="false"]`);
      await page.waitForSelector(`${card}[data-diff-in-reviewed-stack]`);
      await page.setViewport({ width: 390, height: 700 });
      await page.locator('.mr-mobile-files').click();
      await page.waitForSelector('.mr-files-inner[data-mobile-open="true"] .changes-file-tree', { visible: true });
      if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/github-review-mobile-files.png` });
      await page.keyboard.press('Escape');
      await page.waitForSelector('.mr-files-inner', { hidden: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);
      await page.waitForSelector('main .mr-overview-workspace[data-review-panel="true"] .mr-context-review .mr-review');
      await page.waitForSelector('main .mr-overview-header [data-mr-status-label]');
      await byText('//main//summary', 'Checks').click();
      await page.waitForFunction(() => [...document.querySelectorAll('main details[open] li')].some((row) => row.textContent.includes('Lint check') && row.textContent.includes('Passed')));
      await page.locator('main button[aria-haspopup="dialog"][aria-label*="#902"]').click();
      await page.waitForSelector('dialog.pipeline-manager[open] .pipeline-manager-history [data-pipeline-id="902"][aria-current="true"]');
      await page.locator('dialog[open] button[aria-label*="Build job"]').click();
      await byText('//dialog[contains(@class, "pipeline-job-dialog")]//span[@class="job-trace-text"]', 'Build job log output').wait();
      await page.keyboard.press('Escape');
      await page.waitForSelector('dialog.pipeline-job-dialog[open]', { hidden: true });
      await page.locator('dialog[open] button[aria-label="Rerun workflow"]').click();
      await page.waitForSelector('dialog[open] button[aria-label="Rerun workflow"]:not([disabled])');
      await page.locator('dialog[open] .pipeline-manager-history button[data-pipeline-id="903"]').click();
      await page.waitForSelector('dialog[open] .pipeline-manager-history [data-pipeline-id="903"][aria-current="true"]');
      await page.waitForSelector('dialog[open] button[aria-label*="Test job"]');
      assert.equal(await page.$('dialog[open] .job-trace'), null);
      await page.locator('dialog[open] button[aria-label="Cancel workflow"]').click();
      await page.waitForSelector('dialog[open] button[aria-label="Cancel workflow"]:not([disabled])');
      assert.deepEqual(ciWrites, [['POST', '902/rerun'], ['POST', '903/cancel']]);
      await page.keyboard.press('Escape');
      await page.waitForSelector('dialog.pipeline-manager', { hidden: true });
      await page.locator('main button[aria-label="Edit labels"]').click();
      await page.waitForSelector('main select[aria-label="Labels"] option[value="Ready"]');
      await page.select('main select[aria-label="Labels"]', 'Ready');
      await page.locator('main button[title="Ready"]').click();
      await page.waitForFunction(() => !document.querySelector('main button[title="Ready"]'));
      await page.locator('main button[title="Like"][aria-pressed="false"]').click();
      await page.locator('main button[title="Like"][aria-pressed="true"]').click();
      await page.waitForSelector('main button[title="Like"][aria-pressed="false"]:not([disabled])');
      assert.deepEqual(metadataWrites, [{ labels: ['Ready'] }, 'remove-label', { content: '+1' }, 'remove-reaction']);
      await page.locator('main input[aria-label="Reviewer username"]').fill('reviewer-1');
      await byText('//main//button', 'Request review').click();
      await byText('//main//span', 'reviewer-1').wait();
      await page.locator('main button[aria-label="Remove reviewer-1 from reviewers"]').click();
      await page.waitForFunction(() => !document.querySelector('main button[aria-label="Remove reviewer-1 from reviewers"]'));
      await byText('//main//button', 'Close pull request').click();
      await byText('//main//button', 'Close pull request · Confirm').click();
      await byText('//main//button', 'Reopen pull request').click();
      await byText('//main//button', 'Reopen pull request · Confirm').click();
      await byText('//main//button', 'Merge pull request').wait();
      assert.deepEqual(prWrites, [
        { method: 'POST', reviewers: ['reviewer-1'] },
        { method: 'DELETE', reviewers: ['reviewer-1'] },
        { method: 'PATCH', state: 'closed' },
        { method: 'PATCH', state: 'open' },
      ]);

    }
    if (provider === 'github') await byText('//main//header//button', `${slug}/demo`).click();
    else await byText('//main//button', 'Back').click();
    await row.wait();
    assert.match(new URL(page.url()).pathname, new RegExp(`/forge/[^/]+/${slug}/demo$`));
    await page.reload();
    await byText('//main//h1', `${slug}/demo`).wait();
    if (provider === 'github') await page.locator('.workbench-tab-home').click();
    else await byText('//main//button', 'Back').click();
    if (provider === 'github') {
      await page.waitForSelector('main .home-project-row[title="org/first"]');
    } else {
      await byText('//main//button', `${slug}/first`).wait();
    }
    assert.equal(new URL(page.url()).pathname, '/');
    if (provider === 'github') {
      const recent = page.locator('main .home-recent-row::-p-text(Common review)');
      await recent.click();
      await byText('//main//h1', requestTitle).wait();
      await page.locator('.workbench-tab-home').click();
      await page.locator('main .home-command input').fill('https://github.com/octo/demo/pull/7');
      await page.locator('main .home-command button[type="submit"]').click();
      await byText('//main//h1', requestTitle).wait();
      await byText('//main//button', 'Merge pull request').click();
      await byText('//main//button', 'Merge pull request · Confirm').click();
      await page.waitForFunction(() => document.querySelector('main').innerText.includes('Merged'));
      assert.deepEqual(prWrites.at(-1), { method: 'PUT', sha: 'headsha', merge_method: 'merge' });
      await page.locator('header button.workbench-brand').click();
    }
    console.log(`✓ ${provider}: connection, pagination, comment deduplication and deep links${provider === 'github' ? ', branches, source, changes and review' : ', changes and review'}`);
  }
  const openProviderTab = (repo) =>
    page.locator(`.workbench-tab-target[title*="${repo}#7"]`).click();
  await openProviderTab('octo/demo');
  await page.waitForFunction(() => location.pathname.endsWith('/octo/demo/pull-requests/7'));
  await openProviderTab('team/demo');
  await page.waitForFunction(() => location.pathname.endsWith('/team/demo/pull-requests/7'));
  assert.equal(await page.$$eval('.workbench-item-tab', (tabs) => tabs.length), 3);
  await page.waitForSelector('.workbench-tab-target[title$="octo/demo · Files"]');
  console.log('✓ GitHub and Bitbucket tabs remain visible and switch across accounts');
  const originals = await page.evaluate(() => {
    const settings = JSON.parse(localStorage.getItem('githome:connections'));
    const originals = Object.fromEntries(settings.items.map(({ provider, id }) => [provider, id]));
    const secondAccounts = settings.items.map((account) => ({
      ...account, id: `second-${account.provider}`, gitToken: `second-${account.provider}`,
    }));
    localStorage.setItem('githome:connections', JSON.stringify({
      ...settings, items: [...settings.items, ...secondAccounts],
    }));
    return originals;
  });
  await page.reload();
  page.setDefaultTimeout(8000);
  for (const [provider, repo, label, title] of [
    ['github', 'octo/demo', 'GitHub', 'Common review'],
    ['bitbucket', 'team/demo', 'Bitbucket · team', '#7 Common review'],
  ]) {
    const visibleTab = (number) =>
      page.locator(`.workbench-tab-target[title^="${label} · ${number} · ${repo}#7"]`);
    const waitAt = (id) => page.waitForFunction(
      (path) => location.pathname === path, {}, `/forge/${id}/${repo}/pull-requests/7`,
    );
    const openDiscussion = async () => {
      await byText('//main//h1', title).wait();
      if (provider === 'github')
        await page.locator('.mr-overview-segments button::-p-text(Discussion)').click();
    };
    const draft = page.locator('::-p-xpath(//main//form[.//button[normalize-space(.)="Post comment"]]//textarea)');
    try {
      await visibleTab(1).click();
      await waitAt(originals[provider]);
      await openDiscussion();
      await draft.fill(`Draft one for ${provider}`);

      await page.locator('header .workbench-brand').click();
      await page.locator(picker).click();
      await page.locator(`main dialog[open] button[aria-label="${label} · 2"]`).click();
      await page.waitForFunction((id) => new URLSearchParams(location.search).get('account') === id, {}, `second-${provider}`);
      const openSecond = async () => {
        if (provider === 'github') {
          await page.locator('header .workbench-command').click();
          await page.locator('dialog[open] input[aria-label^="GitHub link"]').fill(`${repo}#7`);
          await page.keyboard.press('Enter');
        } else {
          await byText('//main//button', 'Load more').click();
          await byText('//main//button', repo).click();
          await byText('//main//button', '#7 Common review').click();
        }
      };
      const endpoint = provider === 'github'
        ? '/github/repos/octo/demo/pulls/7'
        : '/bitbucket/2.0/repositories/team/demo/pullrequests/7';
      const [detail] = await Promise.all([
        page.waitForResponse((response) => new URL(response.url()).pathname.endsWith(endpoint)),
        openSecond(),
      ]);
      assert.equal(detail.request().headers().authorization, authFor(provider, `second-${provider}`));
      await waitAt(`second-${provider}`);
      await openDiscussion();
      assert.equal(await draft.map((node) => node.value).wait(), '');
      await draft.fill(`Draft two for ${provider}`);

      await visibleTab(1).click();
      await waitAt(originals[provider]);
      assert.equal(await draft.map((node) => node.value).wait(), `Draft one for ${provider}`);
      await visibleTab(2).click();
      await waitAt(`second-${provider}`);
      assert.equal(await draft.map((node) => node.value).wait(), `Draft two for ${provider}`);
    } catch (cause) {
      throw new Error(`Could not switch ${provider} accounts at ${page.url()}`, { cause });
    }
    console.log(`✓ ${provider}: same PR in two accounts uses separate credentials and drafts`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
