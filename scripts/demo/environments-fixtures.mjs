import { marked } from 'marked';
import { people } from './issues-fixtures.mjs';

export const host = 'gitlab.deploy.demo.invalid';
export const projectId = 77;
export const mrIid = 156;
export const previewId = 462497;

const path = 'oneui/frontend/cicd-templates';
const web = `https://${host}/${path}`;
const author = people[0];
const userDetails = {
  anna: {
    job_title: 'Инженер платформы',
    organization: 'Команда разработки',
    location: 'Москва',
    bio: 'Поддерживаю CI/CD и инфраструктуру предпросмотра.',
    public_email: 'anna@example.invalid',
    created_at: '2022-03-14T09:00:00Z',
  },
  max: {
    job_title: 'Инженер по надёжности',
    organization: 'Команда эксплуатации',
    location: 'Санкт-Петербург',
    bio: 'Помогаю командам выкатывать изменения и следить за стабильностью стендов.',
    public_email: 'max@example.invalid',
    created_at: '2023-08-21T09:00:00Z',
  },
};
const date = new Date();
const timeAgo = (minutes) => new Date(date.valueOf() - minutes * 60_000).toISOString();
const branch = 'feature/feat-nova-8180-deploy-mf-app';
const sha = 'ee99a3c0e18f';
const project = {
  id: projectId, name: 'cicd-templates', path_with_namespace: path, web_url: web,
  default_branch: 'main', namespace: { kind: 'group' },
  permissions: { project_access: { access_level: 40 } },
};

function run(id, status, ref, source) {
  return {
    id, iid: id, project_id: projectId, status, ref, source, sha, duration: 82,
    created_at: timeAgo(12), updated_at: timeAgo(10), web_url: `${web}/-/pipelines/${id}`,
    user: author,
  };
}

const pipeline = run(53786127, 'success', `refs/merge-requests/${mrIid}/head`, 'merge_request_event');
const branchPipeline = run(53786093, 'success', branch, 'push');
const mr = {
  id: 1156, iid: mrIid, project_id: projectId, title: 'NOVA-8180 · Деплой микрофронтенда',
  description: 'Демо GitHome. Нажмите на название окружения в карточке пайплайна, чтобы открыть историю деплоев. Деплой и остановка меняют только тестовые данные.',
  state: 'opened', draft: false, source_branch: branch, target_branch: 'main', author,
  assignees: [people[1]], reviewers: [], labels: [], created_at: timeAgo(300), updated_at: timeAgo(10),
  web_url: `${web}/-/merge_requests/${mrIid}`, sha, head_pipeline: pipeline,
  merge_status: 'can_be_merged', detailed_merge_status: 'mergeable',
};

const environments = [
  { id: previewId, name: branch, status: 'success', state: 'available', deployedAt: timeAgo(10) },
  { id: previewId + 1, name: 'dev', status: 'manual', state: 'available', job: 9123, tier: 'development', lastSuccess: true },
  { id: previewId + 2, name: 'stage', status: 'created', state: 'available' },
  { id: previewId + 3, name: 'production', status: 'success', state: 'available', tier: 'production', deployedAt: timeAgo(180), job: 9124 },
  { id: previewId + 4, name: 'storybook/main', status: 'success', state: 'available', old: true },
  { id: previewId + 5, name: 'storybook/dark-mode', status: 'success', state: 'available', old: true },
  { id: previewId + 6, name: 'feature/sidebar', status: 'success', state: 'available' },
  { id: previewId + 7, name: 'feature/deploy-v1', status: 'success', state: 'stopped' },
  { id: previewId + 8, name: 'sandbox', status: 'success', state: 'stopped' },
];

let latestId = 62025;
let latestEnvironmentId = previewId + 20;
const deployments = environments.flatMap((item, environmentIndex) => {
  const count = item.id === previewId ? 24 : item.name === 'stage' ? 0 : 3;
  return Array.from({ length: count }, (_, index) =>
    deployment(item, 62025 - environmentIndex * 100 - index,
      item.id === previewId && index < 4 ? index === 0 ? 'failed' : 'created'
        : index === 0 ? item.lastSuccess ? 'success' : item.status : index % 4 === 1 ? 'failed' : 'success',
      timeAgo((index + 1) * (item.old ? 30_000 : environmentIndex ? 180 : 10)),
      index === 0 ? sha : (0xa19fca13 + index * 7317).toString(16)));
});

function deployment(environment, id, status, time, revision) {
  const isNewest = revision === sha;
  const commit = {
    title: isNewest ? 'NOVA-8180: Деплой микрофронтенда' : "Merge branch 'fix/deploy-config' into 'main'",
    short_id: revision.slice(0, 8), author,
    commit_path: `${web}/-/commit/${revision}`,
  };
  return {
    id, iid: id - 61952 > 0 ? id - 61952 : id, status, ref: environment.name === branch ? branch : 'nova-mf-paas-v0.12.0', sha: revision,
    tag: environment.name !== branch,
    user: { ...author, web_url: `https://${host}/${author.username}` },
    commit,
    created_at: time, updated_at: time,
    finished_at: ['success', 'failed', 'canceled'].includes(status)
      ? new Date(Date.parse(time) + 4 * 60_000).toISOString() : null,
    environment: { id: environment.id, name: environment.name },
    deployable: { id: 9002, name: 'deploy', commit, finished_at: time, pipeline, retry_path: `/${path}/-/jobs/9002/retry` },
  };
}

const preview = (origin, id) => `${origin}/preview/${id}`;

function jobs(pipelineId) {
  return ['build', 'test', 'deploy'].map((stage, index) => ({
    id: 9000 + index, name: stage, stage, status: index === 1 ? 'skipped' : 'success',
    ref: pipelineId === pipeline.id ? pipeline.ref : branch, user: author, pipeline,
    web_url: `${web}/-/jobs/${9000 + index}`,
  }));
}

function visibleDeployment(entry, environment, origin) {
  const root = origin + '/mock-gitlab';
  return {
    ...entry,
    web_path: `${root}/deployments/${entry.id}`,
    user: { ...entry.user, web_url: `${root}/users/${entry.user.username}` },
    commit: { ...entry.commit, commit_path: `${root}/commits/${entry.sha}` },
    ref: { name: entry.ref, ref_path: `${root}/refs/${encodeURIComponent(entry.ref)}` },
    environment: { id: environment.id, name: environment.name },
  };
}

const historyJobId = (item) => 415164683 + item.id;

function historyResponse(url, { name, first = 20, after, orderBy, statuses = [] }) {
  const item = environments.find((entry) => entry.name === name);
  if (!item) return { data: { project: { environment: null } } };
  const limit = Number(first);
  const start = Number(after ?? 0);
  const finished = Boolean(orderBy?.finishedAt);
  const order = (orderBy?.finishedAt ?? orderBy?.createdAt) === 'ASC' ? 1 : -1;
  const stamp = (row) => Date.parse(finished ? row.finished_at : row.created_at);
  const entries = deployments.filter((entry) => entry.environment.id === item.id);
  const last = entries.find((entry) => entry.status === 'success');
  const matched = entries.filter((entry) => !statuses.length || statuses.includes(entry.status.toUpperCase()))
    .sort((a, b) => order * (stamp(a) - stamp(b) || a.id - b.id));
  const actor = (user, publicUrl) => ({
    id: `gid://gitlab/User/${user.id}`, username: user.username, name: user.name,
    avatarUrl: user.avatar_url, webUrl: publicUrl,
  });
  const nodes = matched.slice(start, start + limit).map((entry) => {
    const visible = visibleDeployment(entry, item, url.origin);
    const job = historyJobId(entry);
    const run = entry.status === 'created' && entry.id % 2 === 0 ? branchPipeline : pipeline;
    return {
      id: `gid://gitlab/Deployment/${entry.id}`, iid: entry.iid,
      status: entry.status.toUpperCase(), ref: entry.ref, tag: entry.tag,
      webPath: visible.web_path, createdAt: entry.created_at, finishedAt: entry.finished_at,
      triggerer: actor(entry.user, visible.user.web_url),
      commit: { id: entry.sha, shortId: entry.commit.short_id, message: entry.commit.title,
        webUrl: visible.commit.commit_path, authorName: author.name,
        author: actor(author, visible.user.web_url) },
      job: {
        id: `gid://gitlab/Ci::Build/${job}`,
        name: entry.status === 'created' ? 'deploy:feature' : 'deploy-app:feature',
        webPath: `${url.origin}/mock-gitlab/jobs/${job}`,
        retryPath: `/${path}/-/jobs/${job}/retry`,
        pipeline: { id: `gid://gitlab/Ci::Pipeline/${run.id}`, path: run.web_url },
      },
    };
  });
  return { data: { project: { environment: {
    id: `gid://gitlab/Environment/${item.id}`,
    lastDeployment: last ? { id: `gid://gitlab/Deployment/${last.id}`, job: { name: 'deploy-app:feature' } } : null,
    deployments: { nodes, pageInfo: { endCursor: String(start + limit), hasNextPage: matched.length > start + limit } },
  } } } };
}

function environmentDetails(item, origin) {
  const type = item.name.includes('/') ? item.name.split('/')[0] : null;
  const last = deployments.find((entry) => entry.environment.id === item.id && entry.status === 'success');
  const upcoming = ['dev', 'production', 'stage'].includes(item.name) && !item.deployedNow && item.state !== 'stopped'
    ? { ...deployment(item, item.id + 1, 'created', timeAgo(5), sha), tag: false } : undefined;
  const canOpen = item.state === 'available' && (last || item.external_url);
  return {
    id: item.id, name: item.name, state: item.state, tier: item.tier ?? 'other',
    environment_type: type, name_without_type: type ? item.name.slice(type.length + 1) : item.name,
    external_url: canOpen ? (item.external_url || preview(origin, item.id)) : null,
    can_stop: item.state === 'available',
    can_force_stop: item.state === 'stopping',
    can_delete: item.state === 'stopped',
    auto_stop_at: type === 'feature' && !item.pinned ? new Date(date.valueOf() + 24 * 60 * 60_000).toISOString() : undefined,
    cancel_auto_stop_path: `/${path}/-/environments/${item.id}/cancel_auto_stop`,
    last_deployment: last ? {
      ...visibleDeployment(last, item, origin), is_last: true, tier_in_yaml: item.tier,
      deployable: { ...last.deployable, retry_path: `/${path}/-/jobs/${item.id + 100}/retry` },
      manual_actions: item.job && !item.deployedNow && item.state === 'available'
        ? [{ name: `deploy-${item.name}`, play_path: `/${path}/-/jobs/${item.job}/play` }] : [],
    } : undefined,
    upcoming_deployment: upcoming && visibleDeployment(upcoming, item, origin),
  };
}

function environmentListing(url, response, folder) {
  const scope = url.searchParams.get('scope');
  const search = url.searchParams.get('search')?.trim().toLowerCase();
  const matching = environments.filter((item) => (!folder || item.name.startsWith(folder + '/')) &&
    (!search || search.length < 3 || item.name.toLowerCase().includes(search)));
  const stopped = matching.filter((item) => item.state === 'stopped').length;
  const rows = matching.filter((item) => (item.state === 'stopped') === (scope === 'stopped'))
    .toSorted((a, b) => a.name.localeCompare(b.name));
  const groups = new Map();
  const standalone = [];
  for (const item of rows) {
    const details = environmentDetails(item, url.origin);
    if (folder) standalone.push(details);
    else if (details.environment_type) {
      const existing = groups.get(details.environment_type);
      groups.set(details.environment_type, { name: details.environment_type, size: (existing?.size ?? 0) + 1, latest: details });
    } else standalone.push({ name: item.name, size: 1, latest: details });
  }
  const entries = [...groups.values(), ...standalone];
  const page = Number(url.searchParams.get('page')) || 1;
  const size = Number(url.searchParams.get('per_page')) || 20;
  response.setHeader('X-Next-Page', entries.length > page * size ? page + 1 : '');
  return {
    environments: entries.slice((page - 1) * size, page * size),
    active_count: matching.length - stopped, stopped_count: stopped,
    can_stop_stale_environments: true, review_app: { can_setup_review_app: true, has_review_app: false },
  };
}

function runDeployment(item, previous) {
  item.state = 'available';
  item.status = 'success';
  item.deployedNow = true;
  item.deployedAt = new Date().toISOString();
  const entry = deployment(item, ++latestId, item.status, item.deployedAt, previous?.sha ?? sha);
  entry.finished_at = item.deployedAt;
  if (previous) {
    entry.ref = previous.ref;
    entry.commit = previous.commit;
  }
  deployments.unshift(entry);
}

export function mockEnvironments(method, url, body, response) {
  const pathname = decodeURIComponent(url.pathname);
  const listPath = `/${path}/-/environments`;
  if (pathname === listPath + '.json') return environmentListing(url, response);
  if (pathname.startsWith(listPath + '/folders/') && pathname.endsWith('.json'))
    return environmentListing(url, response, pathname.slice(listPath.length + 9, -5));
  if (method === 'POST' && pathname.endsWith('/cancel_auto_stop.json')) {
    const item = environments.find((item) => pathname === `${listPath}/${item.id}/cancel_auto_stop.json`);
    if (!item) return null;
    item.pinned = true;
    return { message: 'Auto stop canceled' };
  }
  if (pathname === `/${path}/-/merge_requests/${mrIid}/ci_environments_status`) {
    return environments.filter((item) => item.id <= previewId + 3).map((item) => ({
      id: item.id, name: item.name, status: item.status, deployed_at: item.deployedAt,
      url: `/${path}/-/environments/${item.id}?tab=deployment-history`,
      environment_available: item.state === 'available',
      external_url: item.status === 'success' ? preview(url.origin, item.id) : null,
      stop_url: item.state === 'available' && item.status !== 'manual'
        ? `/${path}/-/environments/${item.id}/stop` : undefined,
      details: item.status === 'manual'
        ? { playable_build: { play_path: `/${path}/-/jobs/${item.job}/play` } } : undefined,
    }));
  }
  if (pathname === '/api/graphql') {
    if (body.query?.includes('GitHomeEnvironmentHistory')) return historyResponse(url, body.variables);
    if (/PipelineOverviewStages|PipelineStageOrder|PipelineGraphMetadata/.test(body.query ?? '')) {
      const nodes = ['build', 'test', 'deploy'].map((name, index) => ({
        name, detailedStatus: { group: index === 1 ? 'skipped' : 'success' },
      }));
      return { data: { project: { pipeline: { stages: { nodes, pageInfo: { hasNextPage: false } } } } } };
    }
    return { data: {} };
  }
  if (pathname === '/api/v4/user') return author;
  if (pathname === '/api/v4/users') {
    return people.filter((user) => !url.searchParams.has('username') || user.username === url.searchParams.get('username'));
  }
  if (pathname.startsWith('/api/v4/users/')) {
    const person = people.find(({ id }) => pathname === `/api/v4/users/${id}`);
    return person ? {
      ...person,
      ...userDetails[person.username],
      web_url: `${url.origin}/mock-gitlab/users/${person.username}`,
    } : null;
  }
  if (pathname === '/api/v4/markdown') return { html: marked.parse(body.text ?? '') };
  if (pathname === '/api/v4/projects') return [project];
  if (pathname === '/api/v4/merge_requests') return [mr];
  const root = '/api/v4/projects/';
  const ref = [String(projectId), path].find((candidate) =>
    pathname === root + candidate || pathname.startsWith(root + candidate + '/'));
  if (!ref) return [];
  const endpoint = pathname.slice(root.length + ref.length);
  if (!endpoint) return project;
  if (endpoint === '/merge_requests') return [mr];
  if (endpoint === `/merge_requests/${mrIid}`) return mr;
  if (endpoint === `/merge_requests/${mrIid}/pipelines`) return [pipeline];
  if (endpoint.endsWith('/approvals')) return { approved: false, approved_by: [] };
  if (endpoint === '/repository/readme') return { file_name: 'README.md', content: mr.description };
  if (endpoint === '/repository/tree') {
    return [{ id: sha, name: '.gitlab-ci.yml', path: '.gitlab-ci.yml', type: 'blob' }];
  }
  if (endpoint === '/repository/branches') return [{ name: 'main', default: true }, { name: branch }];
  if (endpoint.startsWith('/repository/branches/')) return { name: endpoint.slice('/repository/branches/'.length) };
  const commitData = (entry) => ({
    ...entry.commit, id: entry.sha, title: entry.commit.title, message: entry.commit.title,
    author_name: author.name, created_at: entry.created_at, committed_date: entry.created_at,
  });
  if (endpoint === '/repository/commits') return [commitData(deployments[0])];
  const commit = endpoint.match(/^\/repository\/commits\/([a-f0-9]+)(?:\/(diff))?$/i);
  if (commit) {
    const entry = deployments.find((deployment) => deployment.sha === commit[1]);
    if (!entry) return null;
    return commit[2]
      ? [{ old_path: '.gitlab-ci.yml', new_path: '.gitlab-ci.yml', a_mode: '100644', b_mode: '100644',
          new_file: false, renamed_file: false, deleted_file: false,
          diff: '@@ -1,2 +1,3 @@\n deploy:\n-  script: ./deploy.sh\n+  script: ./deploy.sh feature\n+  environment: feature' }]
      : commitData(entry);
  }
  const deploymentId = endpoint.match(/^\/deployments\/(\d+)$/);
  if (deploymentId) {
    const entry = deployments.find((deployment) => deployment.id === Number(deploymentId[1]));
    return entry ? {
      ...entry,
      deployable: { ...entry.deployable, id: historyJobId(entry), name: 'deploy-app:feature' },
    } : null;
  }
  const details = endpoint.match(/^\/jobs\/(\d+)(?:\/(trace))?$/);
  if (details && method === 'GET') {
    const id = Number(details[1]);
    const entry = deployments.find((deployment) => historyJobId(deployment) === id);
    if (!entry) return null;
    if (details[2]) return `Preparing environment\nRunning ./deploy.sh feature\nDeployment status: ${entry.status}\n`;
    return {
      id, name: entry.status === 'created' ? 'deploy:feature' : 'deploy-app:feature',
      stage: 'deploy', status: entry.status, ref: entry.ref, pipeline,
      commit: { id: entry.sha, title: entry.commit.title }, created_at: entry.created_at, finished_at: entry.finished_at,
    };
  }
  if (endpoint === '/pipelines') return url.searchParams.has('ref') ? [branchPipeline] : [pipeline, branchPipeline];
  if (endpoint === '/environments') {
    if (method !== 'POST') return environments.map((item) => environmentDetails(item, url.origin));
    if (!body.name || environments.some((item) => item.name === body.name)) return null;
    const item = { id: ++latestEnvironmentId, name: body.name, state: 'available', ...body };
    environments.push(item);
    return environmentDetails(item, url.origin);
  }
  if (method === 'POST' && endpoint === '/environments/stop_stale') {
    const limit = Date.parse(body.before);
    for (const item of environments) {
      if (item.old && (Date.parse(item.deployedAt) || Date.parse(timeAgo(30_000))) < limit) item.state = 'stopped';
    }
    return { message: 'Stale environments stopped' };
  }
  if (endpoint === '/deployments') {
    const name = url.searchParams.get('environment');
    const data = deployments.filter((item) => !name || item.environment.name === name);
    const size = Number(url.searchParams.get('per_page')) || 20;
    const page = Number(url.searchParams.get('page')) || 1;
    response.setHeader('X-Next-Page', data.length > page * size ? page + 1 : '');
    return data.slice((page - 1) * size, page * size);
  }

  const run = endpoint.match(/^\/pipelines\/(\d+)(?:\/(jobs))?$/);
  if (run) {
    const entry = [pipeline, branchPipeline].find((item) => item.id === Number(run[1]));
    return entry ? run[2] ? jobs(entry.id) : entry : null;
  }
  const environment = endpoint.match(/^\/environments\/(\d+)(?:\/(stop))?$/);
  if (environment) {
    const item = environments.find((item) => item.id === Number(environment[1]));
    if (!item) return null;
    if (method === 'POST' && environment[2] === 'stop') item.state = 'stopped';
    if (method === 'DELETE' && item.state === 'stopped') {
      environments.splice(environments.indexOf(item), 1);
      return {};
    }
    return environmentDetails(item, url.origin);
  }
  const action = endpoint.match(/^\/jobs\/(\d+)\/(play|retry)$/);
  if (method === 'POST' && action) {
    const id = Number(action[1]);
    const previous = action[2] === 'retry' && deployments.find((entry) => historyJobId(entry) === id);
    const item = environments.find((item) => action[2] === 'play' ? item.job === id : (previous ? item.id === previous.environment.id : item.id + 100 === id));
    if (!item) return null;
    runDeployment(item, previous || undefined);
    return { id, status: item.status };
  }
  return [];
}
