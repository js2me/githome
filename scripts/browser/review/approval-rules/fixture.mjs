import {
  createFixture,
  host,
  iid,
  mrApiPath,
  projectId,
} from '../../discussion/fixture.mjs';

const projectPath = `/api/v4/projects/${projectId}`;
export const rulePath = mrApiPath + '/approval_rules';
export const statePath = mrApiPath + '/approval_state';
const sha = 'a'.repeat(40);
const members = ['Author', 'Alice', 'Jack', 'Anna'].map((name, index) => ({
  id: 21 + index,
  name,
  username: name.toLowerCase(),
  access_level: 30,
  state: 'active',
}));
const groups = [{ id: 9, name: 'Platform', full_path: 'team/platform' }];
const fields = {
  rule_type: 'regular',
  approvals_required: 2,
  contains_hidden_groups: false,
  report_type: null,
  source_rule: null,
  overridden: false,
  users: [members[1]],
  groups,
  eligible_approvers: members.slice(1, 3),
};
const hidden = {
  id: 4,
  name: 'Restricted',
  ...fields,
  contains_hidden_groups: true,
  groups: [{ id: 29, name: 'Secret', full_path: 'no/leak' }],
  eligible_approvers: [{ id: 95, name: 'Unknown', username: 'do-not-leak' }],
};
const respond = (request, payload, status = 200) =>
  request.respond({
    status,
    contentType: 'application/json',
    body: payload == null ? '' : JSON.stringify(payload),
  });

export function rulesFixture() {
  const base = createFixture();
  const server = {
    calls: [],
    writes: [],
    locked: false,
    allowed: true,
    licensed: true,
    lost: false,
    overwritten: true,
    head: sha,
    rules: [
      { id: 1, name: 'Frontend', ...fields },
      {
        id: 2,
        name: 'Project review',
        ...fields,
        source_rule: { approvals_required: 2 },
      },
      {
        id: 3,
        name: 'CODEOWNERS',
        ...fields,
        rule_type: 'code_owner',
        section: 'UI',
        approvals_required: 1,
      },
      hidden,
      {
        id: 5,
        name: 'Security',
        ...fields,
        rule_type: 'report_approver',
        report_type: 'scan_finding',
      },
    ],
    async handle(request) {
      const path = new URL(request.url()).pathname.replace(
        '/git-proxy/' + host,
        '',
      );
      const method = request.method();
      const send = (data, status) => respond(request, data, status);
      const body = JSON.parse(request.postData() || '{}');
      const target = server.rules.find(
        (rule) => path === rulePath + '/' + rule.id,
      );
      if (method === 'GET') {
        server.calls.push(path);
        if (path === statePath)
          return server.licensed
            ? send({
                approval_rules_overwritten: server.overwritten,
                rules: server.rules.map((rule) => ({
                  ...rule,
                  approved_by: [members[1]],
                  approved: rule.approvals_required === 1,
                })),
              })
            : send({}, 404);
        if (path === mrApiPath + '/approvals')
          return send({
            id: 101,
            project_id: projectId,
            iid,
            state: 'opened',
            approved_by: [{ user: members[1] }],
            approved: false,
            approvals_required: 4,
            approvals_left: 2,
            user_can_approve: false,
            merge_request_approvers_available: server.licensed,
            multiple_approval_rules_available: true,
          });
        if (path === rulePath) return send(server.rules);
        if (target) return send(target);
        if (path === projectPath + '/groups') return send(groups);
        if (path === projectPath + '/members/all') return send(members);
        if (path === projectPath + '/approvals')
          return send({
            disable_overriding_approvers_per_merge_request: server.locked,
            merge_requests_author_approval: false,
            merge_requests_disable_committers_approval: false,
          });
        if (path === projectPath || path === mrApiPath) {
          return base.handle({
            ...request,
            respond(response) {
              const value = JSON.parse(response.body);
              return send(
                path === projectPath
                  ? {
                      ...value,
                      permissions: { project_access: { access_level: 40 } },
                    }
                  : {
                      ...value,
                      sha,
                      diff_refs: { ...value.diff_refs, head_sha: sha },
                    },
              );
            },
          });
        }
      }
      if (
        path === '/api/graphql' &&
        body.query?.includes('ApprovalRulePermission')
      ) {
        const actor = { id: 'gid://gitlab/User/21' };
        return send({
          data: {
            currentUser: actor,
            project: {
              id: 'gid://gitlab/Project/77',
              fullPath: 'team/session',
              userPermissions: { adminAllResources: false },
              mergeRequest: {
                id: 'gid://gitlab/MergeRequest/101',
                sourceBranch: 'feature',
                targetBranch: 'main',
                diffHeadSha: server.head,
                userPermissions: { updateMergeRequest: server.allowed },
                author: actor,
                assignees: { nodes: [] },
              },
            },
          },
        });
      }
      if (method !== 'GET' && path.startsWith(rulePath)) {
        server.writes.push({
          path,
          method,
          body: request.postData() ? body : undefined,
        });
        if (server.lost) return send(null, 204);
        if (method === 'DELETE' && target) {
          server.rules.splice(server.rules.indexOf(target), 1);
          return send(null, 204);
        }
        if (method === 'POST' || (method === 'PUT' && target)) {
          const rule = target ?? { ...fields, id: 6 };
          Object.assign(rule, {
            name: body.name,
            approvals_required: body.approvals_required,
            users: members.filter((item) => body.user_ids.includes(item.id)),
            groups: groups.filter((item) => body.group_ids.includes(item.id)),
          });
          if (!target) server.rules.push(rule);
          return send(rule, target ? 200 : 201);
        }
        return send({}, 404);
      }
      return base.handle(request);
    },
  };
  return server;
}
