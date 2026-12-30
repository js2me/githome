import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:connections', JSON.stringify({
      activeId: 'team-test',
      items: [
        { id: 'team-test', provider: 'gitlab', gitlabUrl: 'https://gitlab.example', gitToken: 'team-token' },
        { id: 'team-read', provider: 'gitlab', gitlabUrl: 'https://gitlab.example', gitToken: 'read-token' },
      ],
    }));
  });

  const errors = [];
  page.on('pageerror', (error) => { errors.push(error); console.error(error); });
  const admin = { id: 1, name: 'Team Admin', username: 'admin', access_level: 40 };
  const inherited = { id: 2, name: 'Inherited User', username: 'inherited', access_level: 30 };
  const candidate = { id: 3, name: 'New Member', username: 'new-member' };
  const secondPage = { id: 4, name: 'Paginated User', username: 'paginated', access_level: 20 };
  const direct = new Map([[1, admin], [2, { ...inherited, access_level: 10 }]]);
  const pending = new Map();
  const changes = [];
  const removal = Promise.withResolvers();
  let archived = false;
  let failInvite = true;

  await mockProxy(page, '*/git-proxy/*', async (request) => {
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/git-proxy\/gitlab\.example\/api\/v4/, '');
    const method = request.method();
    const body = request.postData() ? JSON.parse(request.postData()) : undefined;
    const readOnly = request.headers()['private-token'] === 'read-token';
    const send = (result, status = 200, headers) => request.respond({
      status, contentType: 'application/json', headers, body: result == null ? '' : JSON.stringify(result),
    });

    if (url.pathname.endsWith('/api/graphql') && body?.query?.includes('ProjectGroupMemberships')) {
      const groupMember = (id, name, fullPath, user) => ({
        __typename: 'GroupMember', id: `gid://gitlab/GroupMember/${id}`,
        accessLevel: { integerValue: user.access_level },
        group: { fullName: name, fullPath },
        user: { id: `gid://gitlab/User/${user.id}`, name: user.name, username: user.username },
      });
      return send({ data: { project: { projectMembers: {
        nodes: body.variables.after ? [groupMember(32, 'Partner group', 'partner', secondPage)] : [groupMember(31, 'Parent group', 'group', inherited)],
        pageInfo: body.variables.after ? { hasNextPage: false, endCursor: null } : { hasNextPage: true, endCursor: 'group-page-2' },
      } } } });
    }
    if (path === '/user') return send(readOnly ? inherited : admin);
    if (path === '/users/4') return send({
      ...secondPage, bio: 'Profile biography', job_title: 'Release engineer',
      organization: 'Platform', public_email: 'paginated@example.org',
      website_url: 'https://example.org/engineering', created_at: '2022-03-14T09:00:00Z',
    });
    if (path === '/projects/77') return send({
      id: 77, name: 'Demo', path_with_namespace: 'group/demo',
      archived,
      default_branch: 'main',
      permissions: { group_access: { access_level: readOnly ? 30 : 40 } },
    });
    if (path === '/projects/77/members') return send([...direct.values()]);
    if (path === '/projects/77/members/all') {
      if (url.searchParams.get('page') === '2') return send([secondPage]);
      return send([...direct.values()].filter(({ id }) => id !== inherited.id).concat(inherited), 200, { 'X-Next-Page': '2' });
    }
    if (path === '/users') {
      assert.equal(url.searchParams.get('search'), 'new');
      return send([candidate]);
    }
    if (path === '/projects/77/invitations' && method === 'GET') {
      assert.equal(readOnly, false);
      return send([...pending.values()]);
    }
    if (path === '/projects/77/invitations' && method === 'POST') {
      changes.push({ method, path, body });
      if (failInvite) {
        failInvite = false;
        return send({ status: 'error', message: { 'new-member': 'Invitation blocked' } }, 201);
      }
      if (body.email) pending.set(body.email, { ...body, id: 6, invite_email: body.email });
      else direct.set(Number(body.user_id), { ...candidate, access_level: body.access_level, expires_at: body.expires_at });
      return send({ status: 'success' }, 201);
    }
    if (path === '/projects/77/members/3' && method === 'PUT') {
      changes.push({ method, path, body });
      direct.set(3, { ...candidate, ...body });
      return send(direct.get(3));
    }
    if (path === '/projects/77/members/2' && method === 'DELETE') {
      changes.push({ method, path, unassign: url.searchParams.get('unassign_issuables') });
      await removal.promise;
      direct.delete(2);
      return send(null, 204);
    }
    if (path === '/projects/77/invitations/invite%2Bteam%40example.org' && method === 'DELETE') {
      changes.push({ method, path });
      pending.delete('invite+team@example.org');
      return send(null, 204);
    }
    if (path.includes('/repository/')) return send({}, 404);
    return send([]);
  });

  const selector = (name, role) => `::-p-aria([name=${JSON.stringify(name)}][role="${role}"])`;
  const button = (name) => page.locator(selector(name, 'button'));
  const row = (name) => page.waitForFunction((name) =>
    [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(name)), {}, name);

  await page.goto(`${base}/repository/77`);
  await button('Team').click();
  await page.waitForSelector(selector('Team', 'region'));
  assert.match(page.url(), /\/repository\/77\/team\?account=team-test$/);
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: async (text) => { window.copiedText = text; },
    });
  });
  await button('Copy link').click();
  await page.waitForFunction(
    () => window.copiedText === 'https://gitlab.example/group/demo/-/project_members',
    { timeout: 3000 },
  );
  await row('Paginated User');
  const teamUrl = page.url();
  await button('Paginated User').click();
  const profile = '[role="dialog"][aria-label="User profile"]';
  await page.waitForFunction((profile) =>
    document.querySelector(profile)?.textContent.includes('Profile biography'), {}, profile);
  assert.equal(page.url(), teamUrl);
  const details = await page.$eval(`${profile} dl`, el => el.textContent);
  assert.match(details, /Job titleRelease engineer/);
  assert.match(details, /OrganizationPlatform/);
  assert.match(details, /Member since/);
  assert.equal(await page.$eval(`${profile} a[href^="mailto:"]`, el => el.href), 'mailto:paginated@example.org');
  assert.equal(await page.$eval(`${profile} a[href="https://example.org/engineering"]`, el => el.target), '_blank');
  assert.equal(await page.$eval(`${profile} a[href="https://gitlab.example/paginated"]`, el => el.target), '_blank');
  await button('Copy @mention').click();
  await page.waitForFunction(() => window.copiedText === '@paginated');
  await page.locator(`${profile} button[aria-label="Copy link"]`).click();
  await page.waitForFunction(() => window.copiedText === 'https://gitlab.example/paginated');
  assert.equal(page.url(), teamUrl);
  await page.keyboard.press('Escape');
  await page.waitForSelector(profile, { hidden: true });
  await button('Paginated User').click();
  await page.waitForSelector(profile, { visible: true });
  await page.locator('input[aria-label="Search members"]').click();
  await page.waitForSelector(profile, { hidden: true });
  const search = page.locator('input[aria-label="Search members"]');
  await search.fill('@paginated');
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1 &&
    document.querySelector('tbody')?.textContent.includes('Paginated User'));
  await button('Inherited or shared').click();
  await row('Inherited User');
  await row('Parent group');
  await row('Partner group');
  assert.equal(await page.$(selector('Remove Inherited User', 'button')), null);

  await button('Direct').click();
  await button('Remove Inherited User').click();
  await page.waitForSelector('dialog[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { hidden: true });
  assert.equal(changes.length, 0);
  await button('Remove Inherited User').click();
  await page.locator('dialog[open] input[type=checkbox]').click();
  const deleting = page.waitForRequest(request => request.method() === 'DELETE');
  await button('Remove member').click();
  await deleting;
  const blocksReload = () => page.evaluate(() =>
    !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  assert.ok(await blocksReload());
  await page.evaluate(() => {
    window.addEventListener('popstate', () => { window.wentBack = true; }, { once: true });
    history.back();
  });
  await page.waitForFunction(url => window.wentBack && location.href === url, {}, teamUrl);
  assert.ok(await page.$('dialog[open] button[type=submit]:disabled'));
  removal.resolve();
  await page.waitForFunction(() => !document.querySelector('dialog[open]') && !document.querySelector('tbody')?.textContent.includes('Inherited User'));
  assert.ok(!await blocksReload());
  await button('Inherited or shared').click();
  await row('Inherited User');

  await button('Invite members').click();
  await page.locator('dialog[open] input[type=search]').fill('@new');
  await page.locator('dialog[open] ul button').filter((element) => element.textContent.includes('@new-member')).click();
  await page.select('dialog[open] select', '20');
  await page.$eval('dialog[open] input[type=date]', (input) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '2027-02-05');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.locator('dialog[open] button[type=submit]').click();
  await page.waitForFunction(() => document.querySelector('dialog[open] [role=alert]')?.textContent.includes('Invitation blocked'));
  await page.locator('dialog[open] button[type=submit]').click();
  await row('New Member');

  await page.setViewport({ width: 320, height: 640 });
  const fits = async selector => assert.ok(await page.$$eval(selector, elements =>
    elements.length && elements.every(element => {
      const { left, right } = element.getBoundingClientRect();
      return left >= 0 && right <= innerWidth && element.scrollWidth <= element.clientWidth;
    })), selector);
  await fits('section[aria-label=Team]');
  await fits('tbody tr');
  await fits('tbody tr button');
  await button('Edit access for New Member').click();
  await fits('dialog[open]');
  await fits('dialog[open] .gh-dialog-body');
  await page.select('dialog[open] select', '30');
  await button('Save').click();
  await page.waitForFunction(() => [...document.querySelectorAll('tbody tr')].some((row) =>
    row.textContent.includes('New Member') && row.textContent.includes('Developer')));

  await button('Invite members').click();
  await page.locator(selector('Email address', 'radio')).click();
  await page.locator('dialog[open] input[type=email]').fill('invite+team@example.org');
  await fits('dialog[open] .gh-dialog-body');
  await page.locator('dialog[open] button[type=submit]').click();
  await row('invite+team@example.org');
  await fits('tbody tr');
  await button('Revoke invitation for invite+team@example.org').click();
  await button('Revoke invitation').click();
  await page.waitForFunction(() => document.querySelector('main')?.textContent.includes('No matching members or invitations.'));

  assert.deepEqual(changes, [
    { method: 'DELETE', path: '/projects/77/members/2', unassign: 'true' },
    { method: 'POST', path: '/projects/77/invitations', body: { user_id: '3', access_level: 20, expires_at: '2027-02-05' } },
    { method: 'POST', path: '/projects/77/invitations', body: { user_id: '3', access_level: 20, expires_at: '2027-02-05' } },
    { method: 'PUT', path: '/projects/77/members/3', body: { access_level: 30, expires_at: '2027-02-05' } },
    { method: 'POST', path: '/projects/77/invitations', body: { email: 'invite+team@example.org', access_level: 30 } },
    { method: 'DELETE', path: '/projects/77/invitations/invite%2Bteam%40example.org' },
  ]);

  archived = true;
  await page.reload();
  await row('New Member');
  assert.equal(await page.$(selector('Invite members', 'button')), null);
  assert.equal(await page.$(selector('Edit access for New Member', 'button')), null);
  archived = false;
  await page.goto(`${base}/repository/77/team?account=team-read`);
  await row('New Member');
  assert.equal(await page.$(selector('Invite members', 'button')), null);
  assert.equal(await page.$(selector('Edit access for New Member', 'button')), null);
  assert.deepEqual(errors, []);
  console.log('Team navigation, pagination, permission checks, invitations, updates and removal verified');
} finally {
  await browser.close();
}
