import { mockProxy } from '../mock-proxy.mjs';

export async function mockGitLab(page) {
  const history = [];
  const state = { changed: false, history };
  const user = { id: 8, username: 'dev', name: 'Dev' };
  const project = {
    id: 77,
    name: 'App',
    path: 'app',
    path_with_namespace: 'tools/app',
    default_branch: 'main',
    web_url: 'https://gitlab.example/tools/app',
    permissions: { project_access: { access_level: 20 } },
  };
  const original = '2026-01-01T12:00:00Z';
  const recent = '2026-01-01T12:00:30Z';
  await mockProxy(page, '*/git-proxy/*', async request => {
    const url = new URL(request.url());
    const token = request.headers()['private-token'];
    const path = url.pathname.split('/api/v4').at(-1);
    history.push({ path, search: url.search, token });
    const send = (data, status = 200) =>
      request.respond({
        status,
        contentType: 'application/json',
        body: JSON.stringify(data),
        headers: {
          date: new Date(state.changed ? '2026-01-01T12:01:00Z' : original).toUTCString(),
          'x-next-page': '',
        },
      });
    const pipeline = {
      id: 101,
      iid: 20,
      project_id: 77,
      source: 'push',
      ref: 'main',
      status: state.changed ? 'failed' : 'running',
      created_at: original,
      updated_at: state.changed ? recent : original,
      sha: 'a'.repeat(40),
      web_url: 'https://gitlab.example/tools/app/-/pipelines/101',
    };
    const job = {
      id: 301,
      stage: 'release',
      name: 'deploy',
      status: pipeline.status,
      created_at: original,
      finished_at: state.changed ? recent : null,
      web_url: 'https://gitlab.example/tools/app/-/jobs/301',
    };
    const mr = {
      id: 902,
      iid: 12,
      project_id: 77,
      source_project_id: 77,
      title: 'Publish changes',
      author: { ...user, id: 4 },
      reviewers: [user],
      draft: false,
      state: 'opened',
      target_branch: 'main',
      source_branch: 'release',
      created_at: recent,
      updated_at: recent,
      user_notes_count: 0,
      web_url: 'https://gitlab.example/tools/app/-/merge_requests/12',
    };
    if (path === '/user') return send(user);
    if (path.endsWith('/api/graphql')) return send({ data: { project: null } });
    if (path === '/projects/77') return send(project);
    if (path === `/projects/77/repository/commits/${pipeline.sha}`)
      return send({ id: pipeline.sha, title: 'Publish changes', message: 'Publish changes\n\nDetails' });
    if (path === '/projects/77/pipelines') return send([pipeline]);
    if (path === '/projects/77/pipelines/101') return send({ ...pipeline, tag: false });
    if (path === '/projects/77/pipelines/101/jobs') return send([job]);
    if (path === '/projects/77/jobs/301/trace')
      return request.respond({ status: 200, contentType: 'text/plain', body: 'test output' });
    if (path === '/projects/77/jobs') return send([job, job, { ...job, name: 'build' }]);
    if (path === '/projects/77/repository/branches')
      return send([{ name: 'main' }, { name: 'release/next' }]);
    if (path === '/projects/77/repository/tags') return send([{ name: 'v1' }]);
    if (path === '/projects/77/merge_requests') return send(state.changed ? [mr] : []);
    if (path === '/projects/77/merge_requests/12') return send(mr);
    return send([]);
  });
  return state;
}

export function desktopMock() {
  localStorage.setItem('githome.language', sessionStorage.getItem('test.locale') || 'en');
  localStorage.setItem(
    'githome:connections',
    JSON.stringify({
      activeId: 'one',
      items: ['one', 'two'].map(id => ({
        id,
        provider: 'gitlab',
        gitlabUrl: 'https://gitlab.example',
        gitToken: `token-${id}`,
        credentialsRevision: id,
      })),
    }),
  );
  const pending = [];
  const clicks = new Set();
  const minutes = new Map();
  const interval = window.setInterval.bind(window);
  const clear = window.clearInterval.bind(window);
  window.setInterval = (callback, ms, ...args) => {
    const id = interval(callback, ms, ...args);
    if (ms === 60000) minutes.set(id, callback);
    return id;
  };
  window.clearInterval = id => {
    minutes.delete(id);
    return clear(id);
  };
  window.testNotifications = {
    messages: [],
    tick: () => [...minutes.values()].forEach(callback => callback()),
    open: target => {
      pending.push(target);
      for (const receive of clicks) receive();
    },
    listeners: () => clicks.size,
  };
  window.githomeDesktop = {
    platform: 'linux',
    notifications: {
      getState: async () => ({ permission: 'available' }),
      clear: async () => {
        pending.length = 0;
      },
      show: async message => window.testNotifications.messages.push(message),
      subscribe: listener => {
        clicks.add(listener);
        return () => clicks.delete(listener);
      },
      takePending: async () => pending.splice(0),
    },
  };
}
