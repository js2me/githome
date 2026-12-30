import { mockProxy } from '../../mock-proxy.mjs';

export const projectId = 77;
export const root = '/projects/' + projectId;
export const name = 'release/v2.4+signed';
export const releasePath = root + '/releases/' + encodeURIComponent(name);
export const tagPath = root + '/repository/tags/' + encodeURIComponent(name);
export const assetsPath = releasePath + '/assets/links';
export const sha = 'a'.repeat(40);

export async function fixture(page) {
  const account = {
    id: 'versions-admin',
    provider: 'gitlab',
    gitlabUrl: 'https://git.example',
    gitToken: 'private-fixture',
  };
  await page.evaluateOnNewDocument((account) => {
    const locale = new URL(location.href).searchParams.get('testLocale') ?? 'en';
    // Each language starts a fresh account session with its own query cache.
    account.id += '-' + locale;
    localStorage.setItem('githome.language',locale);
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ activeId: account.id, items: [account] }),
    );
  }, account);
  const project = {
    id: projectId,
    name: 'Demo',
    path_with_namespace: 'team/demo',
    web_url: 'https://git.example/team/demo',
    default_branch: 'main',
  };
  const tag = {
    name,
    message: 'Signed release tag',
    created_at: '2026-11-05T02:00:00Z',
    protected: true,
    target: 'b'.repeat(40),
    commit: {
      id: sha,
      short_id: sha.slice(0, 8),
      authored_date: '2026-11-04T13:00:00Z',
    },
  };
  const server = {
    writes: [],
    tag,
    removed: false,
    role: 40,
    allowed: 40,
    missingResponse: false,
    release: {
      tag_name: name,
      name: 'November release',
      description: 'Approved in **review**',
      created_at: '2026-11-05T02:00:00Z',
      released_at: '2026-11-06T14:10:00Z',
      commit: { id: sha },
      assets: {
        links: [
          {
            id: 11,
            name: 'App.zip',
            url: 'https://cdn.example/app.zip',
            link_type: 'package',
          },
          {
            id: 12,
            name: 'Unsafe',
            url: 'javascript:alert(0)',
            link_type: 'other',
          },
        ],
      },
    },
  };
  const currentTag = () => ({
    ...tag,
    release: server.release
      ? { tag_name: name, description: server.release.description }
      : null,
  });
  const currentProject = () => ({
    ...project,
    permissions: { group_access: { access_level: server.role } },
  });
  await mockProxy(page, '*/git-proxy/*', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4')[1] ?? '';
    const method = request.method();
    const send = (payload, status = 200) =>
      request.respond({
        status,
        contentType: 'application/json',
        body: payload === null ? '' : JSON.stringify(payload),
      });
    if (method === 'GET') {
      if (path === '/user')
        return send({ id: 80, name: 'Example', username: 'user' });
      if (path === root) return send(currentProject());
      if (path === root + '/repository/tags')
        return send(server.removed ? [] : [currentTag()]);
      if (path === tagPath)
        return server.removed ? send({}, 404) : send(currentTag());
      if (path === root + '/releases')
        return send(server.release ? [server.release] : []);
      if (path === releasePath)
        return server.release ? send(server.release) : send({}, 404);
      if (path === root + '/protected_tags')
        return send([
          {
            name: 'release/*',
            create_access_levels: [{ access_level: server.allowed }],
          },
        ]);
    } else if (path) {
      const body = request.postData()
        ? JSON.parse(request.postData())
        : undefined;
      server.writes.push({ method, path, body });
      if (server.missingResponse) return send(null, 204);
      if (path === releasePath && method === 'PUT') {
        Object.assign(server.release, body);
        return send(server.release);
      }
      if (path === releasePath && method === 'DELETE') {
        const previous = server.release;
        server.release = null;
        return send(previous);
      }
      if (path === root + '/releases' && method === 'POST') {
        server.release = {
          ...body,
          commit: { id: sha },
          assets: { links: [] },
          released_at: body.released_at ?? '2026-12-10T00:00:00Z',
        };
        return send(server.release, 201);
      }
      if (path === tagPath && method === 'DELETE') {
        server.removed = true;
        return send(null, 204);
      }
      if (path === assetsPath && method === 'POST') {
        const item = {
          ...body,
          id: 13,
          direct_asset_url:
            'https://git.example/team/demo/-/releases/' +
            name +
            '/downloads' +
            body.direct_asset_path,
        };
        server.release.assets.links.push(item);
        return send(item, 201);
      }
      if (path === assetsPath + '/13') {
        const items = server.release.assets.links;
        const item = items.find((item) => item.id === 13);
        if (method === 'PUT') Object.assign(item, body);
        if (method === 'DELETE') items.splice(items.indexOf(item), 1);
        return send(item);
      }
      return send({}, 404);
    }
    return send([]);
  });
  return server;
}
