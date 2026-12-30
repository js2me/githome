import { readFileSync } from 'node:fs';
import { mockProxy } from '../../mock-proxy.mjs';

function png(size) {
  return readFileSync(new URL(`../../../../resources/icons/${size}x${size}.png`, import.meta.url));
}
export const initial = png(128);
export const replacement = png(64);
const host = 'avatars.example.test';
const remote = 'https://external.example.test/logo.png';
export async function fixture(page) {
  const project = {
    id: 77,
    name: 'Portal',
    path: 'portal',
    path_with_namespace: 'team/portal',
    web_url: 'https://' + host + '/team/portal',
    visibility: 'private',
    description: '',
    default_branch: 'main',
    avatar_url: null,
  };
  const group = {
    id: 8,
    name: 'Team',
    path: 'team',
    full_path: 'team',
    visibility: 'private',
    avatar_url: remote,
  };
  const state = {
    project: null,
    group: initial,
    next: initial,
    editable: true,
    scheduled: false,
    writes: [],
    errors: [],
    verify: true,
  };
  page.on('pageerror', (error) => state.errors.push(error.message));
  page.on('request', (request) => {
    if (request.url().startsWith('https://external.example.test/'))
      state.errors.push(request.url());
  });
  await page.evaluateOnNewDocument(
    (site, language) => {
      const account = {
        id: 'test',
        provider: 'gitlab',
        gitToken: 'fixture',
        gitlabUrl: 'https://' + site,
      };
      localStorage.setItem('githome.language', language);
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({ items: [account], activeId: account.id }),
      );
    },
    host,
    process.env.TEST_LANGUAGE ?? 'en',
  );
  await mockProxy(page, '*/git-proxy/*', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4')[1] ?? '';
    let data = [];
    if (url.pathname.endsWith('/api/graphql')) {
      const query = JSON.parse(request.postData()).query ?? '';
      const subject = query.includes('GroupManagement') ? 'Group/8' : 'Project/77';
      data = {
        data: {
          subject: {
            id: 'gid://gitlab/' + subject,
            userPermissions: { edit: state.editable, rename: true },
            isSelfDeletionScheduled: false,
            markedForDeletion: state.scheduled,
          },
        },
      };
    }
    if (path === '/user') data = { id: 1, name: 'Developer', username: 'developer' };
    if (path === '/projects') data = [project];
    if (path === '/groups') data = [group];
    if (path === '/markdown') data = { html: '<p>Portal</p>' };
    if (path === '/projects/77') data = project;
    if (path === '/groups/8' || path === '/groups/team') data = group;
    const kind = path.startsWith('/groups/') ? 'group' : 'project';
    if (path.endsWith('/avatar')) {
      if (request.headers()['private-token'] !== 'fixture')
        state.errors.push('Avatar without account');
      return request.respond({
        status: state[kind] ? 200 : 404,
        contentType: 'image/png',
        body: state[kind] ?? '',
      });
    }
    if (path && path !== '/markdown' && request.method() !== 'GET') {
      state.writes.push([request.method(), path]);
      if (!/^multipart\/form-data; boundary=/.test(request.headers()['content-type']))
        state.errors.push('Missing multipart body');
      state[kind] = state.next;
      data.avatar_url = state.next ? remote : null;
      if (!state.verify) state[kind] = null;
    }
    return request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  });
  return state;
}
