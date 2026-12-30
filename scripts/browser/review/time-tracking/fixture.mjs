import { createFixture, host, iid, mrApiPath, projectId } from '../../discussion/fixture.mjs';

export function timeFixture() {
  const discussion = createFixture();
  const user = { id: 'gid://gitlab/User/21', name: 'Alex Reed', username: 'alex' };
  const reviewer = { id: 'gid://gitlab/User/27', name: 'Sam Johnson', username: 'sam' };
  const state = {
    reads: 0,
    mutations: [],
    admin: true,
    estimate: 14400,
    older: false,
    changed: false,
    lost: false,
    step: 0,
    logs: [
      'Review session history',
      'Cover retry behavior',
      'Check the new tests',
      'Feature flags',
      'Deploy preview',
      'Documentation',
      'Design review',
    ].map((summary, i) => ({
      id: 'gid://gitlab/Timelog/' + (201 + i),
      timeSpent: 900,
      user: i % 2 ? reviewer : user,
      summary,
      spentAt: '2026-07-0' + (7 - i) + 'T12:00:00Z',
      userPermissions: { deleteTimelog: i % 2 === 0 },
    })),
  };
  const duration = (n) =>
    n
      ? (Math.floor(n / 3600) ? Math.floor(n / 3600) + 'h ' : '') +
        (n % 3600 ? Math.floor((n % 3600) / 60) + 'm' : '')
      : null;
  const stats = () => {
    const spent = state.logs.reduce((sum, item) => sum + item.timeSpent, 0);
    return {
      time_estimate: state.estimate,
      total_time_spent: spent,
      human_time_estimate: duration(state.estimate),
      human_total_time_spent: duration(spent),
    };
  };
  const updated = () => '2026-07-12T10:00:' + String(state.step).padStart(2, '0') + 'Z';
  state.handle = async (req) => {
    const path = new URL(req.url()).pathname.replace('/git-proxy/' + host, '');
    const json = (data, status = 200) =>
      req.respond({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (
      req.method() === 'GET' &&
      (path === mrApiPath || path === '/api/v4/projects/' + projectId)
    ) {
      return discussion.handle({
        ...req,
        respond: ({ body }) =>
          json({
            ...JSON.parse(body),
            ...(path === mrApiPath
              ? { time_stats: stats(), updated_at: updated() }
              : { permissions: { project_access: { access_level: state.admin ? 30 : 15 } } }),
          }),
      });
    }
    if (path === '/api/graphql') {
      const { query, variables } = JSON.parse(req.postData());
      if (query.includes('query MrTimeReport')) {
        state.reads++;
        if (state.older)
          return json({
            errors: [{ message: 'unknown field', extensions: { code: 'undefinedField' } }],
          });
        const start = variables.after ? Number(variables.after) : 0;
        const end = start + 5;
        const now = stats();
        return json({
          data: {
            currentUser: { id: user.id },
            project: {
              id: 'gid://gitlab/Project/77',
              archived: false,
              mergeRequest: {
                id: 'gid://gitlab/MergeRequest/101',
                iid: String(iid),
                updatedAt: updated(),
                userPermissions: { adminMergeRequest: state.admin },
                timeEstimate: now.time_estimate,
                totalTimeSpent: now.total_time_spent,
                humanTimeEstimate: now.human_time_estimate,
                humanTotalTimeSpent: now.human_total_time_spent,
                timelogs: {
                  nodes: state.logs.slice(start, end),
                  pageInfo: { hasNextPage: end < state.logs.length, endCursor: String(end) },
                },
              },
            },
          },
        });
      }
      if (query.includes('mutation LogMrTime') || query.includes('mutation DeleteMrTime')) {
        const input = variables.input;
        const type = query.includes('mutation LogMrTime') ? 'timelogCreate' : 'timelogDelete';
        state.mutations.push([type, input]);
        if (state.lost) return json({}, 502);
        let timelog;
        if (type === 'timelogCreate') {
          timelog = {
            id: 'gid://gitlab/Timelog/499',
            user,
            summary: input.summary,
            spentAt: input.spentAt ?? updated(),
            timeSpent: 1800,
            userPermissions: { deleteTimelog: true },
          };
          state.logs.unshift(timelog);
        } else {
          const index = state.logs.findIndex((item) => item.id === input.id);
          if (index < 0) return json({}, 404);
          timelog = state.logs.splice(index, 1)[0];
        }
        state.step++;
        return json({ data: { [type]: { errors: [], timelog } } });
      }
    }
    if (path.startsWith(mrApiPath + '/') && req.method() === 'POST') {
      const type = path.split('/').at(-1);
      if (
        ['time_estimate', 'add_spent_time', 'reset_spent_time', 'reset_time_estimate'].includes(
          type,
        )
      ) {
        const body = JSON.parse(req.postData());
        state.mutations.push([type, body]);
        if (type === 'time_estimate') state.estimate = 7200;
        if (type === 'reset_time_estimate') state.estimate = 0;
        if (type === 'reset_spent_time') state.logs = [];
        if (type === 'add_spent_time')
          state.logs.push({
            ...state.logs[0],
            id: 'gid://gitlab/Timelog/480',
            timeSpent: -600,
            summary: body.summary,
          });
        state.step++;
        return json(stats());
      }
    }
    return discussion.handle(req);
  };
  return state;
}
