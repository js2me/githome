export const host = 'cloning.example.test';
export const project = {
  id: 77,
  name: 'Portal',
  path: 'portal',
  path_with_namespace: 'platform/web/portal',
  visibility: 'private',
  default_branch: 'main',
  web_url: 'https://' + host + '/root/platform/web/portal',
  http_url_to_repo: 'https://' + host + '/root/platform/web/portal.git',
  ssh_url_to_repo: 'ssh://git@ssh.example.test:2222/platform/web/portal.git',
};
export const state = { writes: [], project: { ...project } };
export function respond(request) {
  const url = new URL(request.url());
  const path = url.pathname.split('/api/v4')[1] ?? '';
  const json = (data) =>
    request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  if (url.pathname.endsWith('/api/graphql')) return json({ data: {} });
  if (path === '/user')
    return json({ id: 42, username: 'tester', name: 'Tester' });
  if (path === '/markdown') return json({ html: '' });
  if (request.method() !== 'GET') state.writes.push([request.method(), path]);
  if (path === '/projects/' + state.project.id) return json(state.project);
  if (path.endsWith('projects')) return json([state.project]);
  return json([]);
}
export function setup(host) {
  const account = {
    id: 'test',
    provider: 'gitlab',
    gitToken: 'fixture-secret',
    gitlabUrl: 'https://' + host + '/root',
  };
  if (!localStorage.getItem('githome.language'))
    localStorage.setItem('githome.language', 'en');
  localStorage.setItem(
    'githome:connections',
    JSON.stringify({ items: [account], activeId: account.id }),
  );
  window.nativeActions = [];
  window.copied = [];
  Object.defineProperty(navigator, 'clipboard', {
    value: {
      writeText: async (text) => {
        if (window.failCopy) throw Error('denied');
        window.copied.push(text);
      },
    },
  });
  if (localStorage.getItem('cloneNative') !== 'yes') return;
  const entry = {
    id: 'native',
    path: '/work/portal',
    projectId: 77,
    connectionId: 'test',
  };
  const entries = [];
  window.githomeDesktop = {
    platform: 'linux',
    localCopies: {
      list: async () => ({ ok: true, value: entries }),
      inspect: async () => ({
        ok: true,
        value: {
          entry,
          branch: 'main',
          head: 'abc',
          tracking: null,
          remotes: [
            {
              name: 'origin',
              transport: 'web',
              origin: 'https://' + host,
              host,
              path: 'root/platform/web/portal',
            },
          ],
        },
      }),
    },
    localCloning: {
      getDirectory: async () => ({ ok: true, value: '/work' }),
      clone: async ({ token, ...request }) => {
        window.nativeActions.push({
          ...request,
          correctToken: token === account.gitToken,
        });
        if (window.nativeGate) await window.nativeGate.promise;
        if (window.nativeError) return { ok: false, error: 'cloneExists' };
        if (window.cancelClone) return { ok: true, value: null };
        entries.push(entry);
        return { ok: true, value: entry };
      },
    },
  };
}
