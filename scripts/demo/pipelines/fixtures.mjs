import { host, projectId } from '../environments-fixtures.mjs';
import { people } from '../issues-fixtures.mjs';

const path = 'demo/observability';
const web = `https://${host}/${path}`;
const project = {
  id: projectId, name: 'observability', path_with_namespace: path,
  default_branch: 'master', web_url: web, namespace: { kind: 'group' },
  permissions: { project_access: { access_level: 40 } },
};

const now = Date.now();
const timestamp = (minutes) => new Date(now - minutes * 60_000).toISOString();
const runs = Array.from({ length: 13 }, (_, index) => {
  const id = 54325406 - index * 242;
  return {
    id, iid: id, project_id: projectId, source: 'push',
    status: index === 1 ? 'running' : index === 4 ? 'failed' : index === 8 ? 'canceled' : 'manual',
    ref: index === 12 ? 'feature/metrics' : 'master',
    sha: (0xc1555f23 - index * 977).toString(16).padEnd(40, 'a'),
    created_at: timestamp(13 + index * 72), updated_at: timestamp(5 + index * 72),
    user: people[index % people.length], web_url: `${web}/-/pipelines/${id}`,
  };
});

const jobsByRun = new Map(runs.map((run, index) => {
  const passedBuild = index === 1 ? 'running' : index === 8 ? 'canceled' : 'success';
  const prod = index === 2 || index === 9 ? 'success' : index === 4 ? 'failed' : index === 8 ? 'skipped' : 'manual';
  const specs = [
    ['.pre', 'generate:downstream', 'success'],
    ['.pre', 'lint:devkit', 'success'],
    ['test', 'lint', 'success'],
    ['test', 'smoke 1/2', 'success'],
    ['test', 'smoke 2/2', 'success'],
    ['test', 'tests', 'success'],
    ['test', 'types', 'success'],
    ['build-front', 'build-front', passedBuild],
    ['deploy-front', 'deploy-dev', index === 0 ? 'success' : 'manual'],
    ['deploy-front', 'deploy-prod', prod],
    ['deploy-front', 'deploy-stage', 'manual'],
    ['build-server-image', 'build-server-image', 'manual'],
    ['deploy', 'deploy:server', index === 9 ? 'success' : 'skipped'],
    ['verify', 'verify-prod', prod === 'success' ? 'success' : 'skipped'],
  ];
  return [run.id, specs.map(([stage, name, status], jobIndex) => {
    const id = run.id * 100 + jobIndex;
    const end = Date.parse(run.updated_at) - (specs.length - 1 - jobIndex) * 10_000;
    const completed = status === 'success' || status === 'failed';
    return {
      id, stage, name, status, ref: run.ref, user: run.user, pipeline: run,
      created_at: run.created_at,
      started_at: completed || status === 'running' ? new Date(end - 30_000).toISOString() : null,
      finished_at: completed ? new Date(end).toISOString() : null,
      web_url: `${web}/-/jobs/${id}`,
    };
  })];
}));

const allJobs = [...jobsByRun.values()].flat();
const numberFromGid = (value) => Number(value?.split('/').at(-1));
const page = (nodes, first = nodes.length, after = 0) => {
  const end = after + first;
  return {
    nodes: nodes.slice(after, end),
    pageInfo: { hasNextPage: end < nodes.length, endCursor: end < nodes.length ? String(end) : null },
  };
};

const graphJobs = (jobs) => jobs.map((job) => ({
  id: `gid://gitlab/Ci::Build/${job.id}`,
  name: job.name, kind: 'BUILD', status: job.status.toUpperCase(),
  stage: { name: job.stage }, retried: false,
  webPath: `/${path}/-/jobs/${job.id}`,
  createdAt: job.created_at, startedAt: job.started_at, finishedAt: job.finished_at,
  schedulingType: job.status === 'manual' ? 'MANUAL' : null,
  detailedStatus: {
    action: job.status === 'manual'
      ? { path: `/${path}/-/jobs/${job.id}/play`, icon: 'play', method: 'POST' }
      : null,
  },
}));

function graphResponse(body) {
  const { query = '', variables = {} } = body;
  if (query.includes('query PipelineJobSummaries')) {
    const first = Number(query.match(/(?:jobs|stages)\(first: (\d+)/)?.[1] ?? 100);
    const entries = Object.entries(variables).filter(([key]) => /^run\d+$/.test(key));
    return { data: { project: Object.fromEntries(entries.map(([key, gid]) => {
      const jobs = jobsByRun.get(numberFromGid(gid));
      return [key, jobs ? {
        jobs: page(graphJobs(jobs), first, Number(variables[`after${key.slice(3)}`] ?? 0)),
        stages: page([...new Set(jobs.map((job) => job.stage))].map((name) => ({ name })),
          first, Number(variables[`stagesAfter${key.slice(3)}`] ?? 0)),
      } : null];
    })) } };
  }
  if (/PipelineGraphMetadata|PipelineStageOrder|PipelineJobHistory|PipelineOverviewStages/.test(query)) {
    const jobs = jobsByRun.get(numberFromGid(variables.id));
    return { data: { project: { pipeline: jobs ? {
      stages: page([...new Set(jobs.map((job) => job.stage))].map((name) => ({ name }))),
      jobs: page(graphJobs(jobs)),
      manualJobs: page(graphJobs(jobs.filter((job) => job.status === 'manual'))),
      totalJobs: jobs.length,
    } : null } } };
  }
}

export function mockPipelines(method, url, body, response) {
  if (url.pathname === '/api/graphql') return graphResponse(body);
  if (url.pathname === '/api/v4/projects') return [project];
  const root = `/api/v4/projects/${projectId}`;
  if (url.pathname === root) return project;
  if (!url.pathname.startsWith(`${root}/`)) return;
  const endpoint = url.pathname.slice(root.length);
  if (endpoint === '/pipelines' && method === 'GET') {
    const ref = url.searchParams.get('ref');
    const status = url.searchParams.get('status');
    const source = url.searchParams.get('source');
    const username = url.searchParams.get('username');
    if (url.searchParams.get('scope') === 'tags') return [];
    return runs.filter((run) =>
      (!ref || run.ref === ref) && (!status || run.status === status) &&
      (!source || run.source === source) && (!username || run.user.username === username),
    );
  }
  const runRoute = endpoint.match(/^\/pipelines\/(\d+)(?:\/(jobs|bridges|test_report_summary|cancel|retry))?$/);
  if (runRoute) {
    const run = runs.find((item) => item.id === Number(runRoute[1]));
    if (!run) return null;
    if (runRoute[2] === 'jobs') return jobsByRun.get(run.id);
    if (runRoute[2] === 'bridges') return [];
    if (runRoute[2] === 'test_report_summary') return { total: {}, test_suites: [] };
    if (method === 'POST' && ['cancel', 'retry'].includes(runRoute[2])) {
      run.status = runRoute[2] === 'cancel' ? 'canceled' : 'running';
    }
    return run;
  }
  const jobRoute = endpoint.match(/^\/jobs\/(\d+)(?:\/(trace|play|retry|cancel))?$/);
  if (jobRoute) {
    const job = allJobs.find((item) => item.id === Number(jobRoute[1]));
    if (!job) return null;
    if (jobRoute[2] === 'trace') {
      return `GitHome mock CI\n\nRunning ${job.name}\nStatus: ${job.status}\n`;
    }
    if (method === 'POST') {
      job.status = jobRoute[2] === 'cancel' ? 'canceled' : 'success';
      job.finished_at = new Date().toISOString();
    }
    return job;
  }
  if (endpoint === '/repository/branches') {
    return ['master', 'feature/metrics'].filter((name) =>
      name.includes(url.searchParams.get('search') ?? ''),
    ).map((name) => ({ name, default: name === 'master' }));
  }
  if (endpoint.startsWith('/repository/branches/')) {
    return { name: endpoint.slice('/repository/branches/'.length) };
  }
  if (endpoint === '/repository/tags') return [];
  if (endpoint === '/repository/tree') return [];
  if (endpoint === '/merge_requests') return [];
  if (endpoint === '/repository/readme') {
    return { file_name: 'README.md', content: 'Демо пайплайнов GitHome. Все данные вымышлены.' };
  }
  if (endpoint === '/pipelines' && method !== 'GET') {
    response.statusCode = 405;
    return { message: 'Создание пайплайнов недоступно в демо' };
  }
}
