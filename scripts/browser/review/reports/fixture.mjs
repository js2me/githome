import { createFixture, currentHead, host, iid, mrApiPath, projectId } from '../../discussion/fixture.mjs';

const branch = 'release/next';
const projectPath = '/api/v4/projects/' + projectId;
const trainPath = projectPath + '/merge_trains/' + encodeURIComponent(branch);
const entries = [
  'Connect notifications',
  'Sync billing terms',
  'Rotate session logs',
  'Make sessions independent',
  'Fix search aliases',
  'Update team calendar',
  'Remove old invites',
].map((title, index) => ({
  id: 98 + index,
  target_branch: branch,
  status: index < 4 ? 'fresh' : 'idle',
  merge_request: { id: index === 3 ? 101 : 450 + index, iid: index + 4, title, project_id: projectId },
  pipeline:
    index < 5
      ? {
          id: 141 + index,
          project_id: projectId,
          status: index < 3 ? 'success' : 'running',
          web_url:
            'https://' +
            (index === 4 ? 'untrusted.test' : host) +
            '/team/session/-/pipelines/' +
            (141 + index) +
            '?private=token',
        }
      : null,
}));
export function createReportsFixture() {
  const base = createFixture();
  const data = {
    head: currentHead,
    role: 40,
    scheduled: true,
    canMerge: true,
    capabilities: true,
    failedChecks: true,
    hold: null,
    trainError: 0,
    checks: [
      {
        id: 1,
        name: 'Compliance policy',
        external_url: 'https://audit.example.test/internal?secret=hidden',
        status: 'failed',
      },
      { id: 2, name: 'Deployment window', external_url: '', status: 'pending' },
      {
        id: 3,
        name: 'Team sign-off',
        external_url: 'https://account:private@vote.example.test/notify',
        status: 'passed',
      },
    ],
    train: structuredClone(entries),
    writes: [],
    reads: [],
    strategy: 'MERGE_TRAIN',
    retryResponse: 202,
  };
  const target = (mr) => ({
    ...mr,
    target_branch: branch,
    sha: data.head,
    diff_refs: { ...mr.diff_refs, head_sha: data.head },
    user: { can_merge: data.canMerge },
    merge_when_pipeline_succeeds: data.scheduled,
    detailed_merge_status: data.failedChecks ? 'status_checks_must_pass' : 'mergeable',
  });
  data.handle = async (req) => {
    const url = new URL(req.url());
    const path = url.pathname.replace('/git-proxy/' + host, '');
    const query = Object.fromEntries(url.searchParams);
    const method = req.method();
    const json = (value, status = 200, headers = {}) =>
      req.respond({ status, contentType: 'application/json', headers, body: JSON.stringify(value) });
    if (path === '/api/graphql') {
      const { query, variables } = JSON.parse(req.postData());
      if (query.includes('GitHomeMergeOptions'))
        return json({
          data: {
            project: {
              mergeRequestsFfOnlyEnabled: true,
              mergeRequest: {
                mergeable: true,
                mergeOngoing: false,
                autoMergeEnabled: data.scheduled,
                availableAutoMergeStrategies: data.scheduled || !data.strategy ? [] : [data.strategy],
                diffHeadSha: data.head,
                shouldRemoveSourceBranch: false,
                forceRemoveSourceBranch: false,
                commitCount: 2,
                squashReadOnly: false,
                squashOnMerge: false,
                defaultMergeCommitMessage: null,
                defaultSquashCommitMessage: null,
                mergeError: null,
                headPipeline: null,
                userPermissions: { canMerge: data.canMerge, removeSourceBranch: false },
              },
            },
          },
        });
      if (query.includes('GitHomeMergeChecks'))
        return json({
          data: {
            project: {
              mergeRequest: {
                mergeabilityChecks: data.failedChecks
                  ? [{ identifier: 'STATUS_CHECKS_MUST_PASS', status: 'FAILED' }]
                  : [],
              },
            },
          },
        });
      if (query.includes('mutation')) {
        data.writes.push(['graphql', variables.input]);
        if (query.includes('GitHomeMergeRequest')) {
          data.scheduled = true;
          data.train = structuredClone(entries);
          return json({
            data: {
              mergeRequestAccept: { errors: [], mergeRequest: { state: 'OPENED', autoMergeEnabled: true } },
            },
          });
        }
        return json({ errors: [{ message: 'Unexpected mutation' }] });
      }
    }
    if (path === trainPath && method === 'GET') {
      data.reads.push(['train', query]);
      if (data.trainError) return json({}, data.trainError);
      const first = query.page === '1';
      return json((first ? data.train.slice(0, 3) : data.train.slice(3)).reverse(), 200, {
        'X-Page': query.page,
        'X-Next-Page': first ? '2' : '',
        'X-Total-Pages': '2',
      });
    }
    if (path === mrApiPath + '/status_checks' && method === 'GET') {
      data.reads.push(['checks', query]);
      if (data.hold) await data.hold.promise;
      return json(data.checks);
    }
    if (path.startsWith(mrApiPath) && method !== 'GET') {
      data.writes.push([method, path, req.postData() || '']);
      if (path === mrApiPath + '/status_checks/1/retry' && method === 'POST') {
        if (data.retryResponse !== 202) return json({}, data.retryResponse);
        data.checks[0].status = 'pending';
        return json({ message: '202 Accepted' }, 202);
      }
      if (path === mrApiPath + '/cancel_auto_merge' && method === 'POST') {
        data.scheduled = false;
        data.train = data.train.filter((entry) => entry.merge_request.iid !== iid);
        return json(target({ id: 101, iid, project_id: projectId }), 201);
      }
      return json({ message: 'Unexpected write' }, 403);
    }
    return base.handle({
      ...req,
      respond: (reply) => {
        if (path === projectPath)
          return json({
            ...JSON.parse(reply.body),
            permissions: { project_access: { access_level: data.role } },
            ...(data.capabilities
              ? { merge_trains_enabled: true, only_allow_merge_if_all_status_checks_passed: true }
              : {}),
          });
        if (path === mrApiPath) return json(target(JSON.parse(reply.body)));
        return req.respond(reply);
      },
    });
  };
  return data;
}
