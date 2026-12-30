import { vi } from 'vitest';
import type { ApprovalScope } from '../contracts';
import type { RuleFields } from '../rules';

const connection = {
  id: 'current',
  provider: 'gitlab',
  gitToken: 'fixture',
  gitlabUrl: 'https://git.example',
} as const;
export const project: ApprovalScope = {
  connection,
  id: 7,
  fullPath: 'team/docs',
  kind: 'projects',
};
export const group: ApprovalScope = {
  connection,
  id: 27,
  fullPath: 'team',
  kind: 'groups',
};
export const signal = new AbortController().signal;
export const setting = (value: boolean, source: string | null = null) => ({
  value,
  locked: !!source,
  inherited_from: source,
  enforced_by_policy: false,
});
export function policy() {
  return {
    allow_author_approval: setting(true),
    allow_committer_approval: setting(true),
    allow_overrides_to_approver_list_per_merge_request: setting(true),
    retain_approvals_on_push: setting(false),
    selective_code_owner_removals: setting(false),
    require_reauthentication_to_approve: setting(false),
    require_password_to_approve: setting(false),
  };
}
const person = {
  id: 10,
  username: 'ada',
  name: 'Ada',
  access_level: 40,
  state: 'active',
};
const team = { id: 11, full_path: 'app/reviewers', name: 'Reviewers' };
export const branch = { id: 4, name: 'release/*', inherited: true };
export const fields: RuleFields = {
  name: 'Reviews',
  required: 1,
  mode: 'selected',
  any: false,
  branches: [branch],
  members: [
    { id: person.id, path: person.username, name: person.name, kind: 'user' },
    { id: team.id, path: team.full_path, name: team.name, kind: 'group' },
  ],
};
export const row = (id = 51) => ({
  id,
  name: fields.name,
  approvals_required: 1,
  rule_type: 'regular',
  report_type: null,
  users: [person],
  groups: [team],
  eligible_approvers: [person, { ...person, id: 12, username: 'dan' }],
  contains_hidden_groups: false,
  protected_branches: [branch],
  applies_to_all_protected_branches: false,
});
export function fixture(scope: ApprovalScope = project) {
  const root = scope.kind === 'groups';
  const base = `/${scope.kind}/${scope.id}`;
  const data = {
    actor: 'gid://gitlab/User/9',
    editable: true,
    level: root ? 50 : 40,
    admin: false,
    available: true,
    multiple: true,
    archived: false,
    pending: false,
    disabled: false,
    parent: false,
    fullPath: scope.fullPath,
    users: [person],
    groups: [team],
    branches: [branch],
    settings: policy() as Record<string, unknown>,
    rules: [{ ...row(), applies_to_all_protected_branches: root }],
    writeStatus: 0,
    ignore: false,
    afterWrite: false,
    failAfterWrite: false,
    wrongRule: false,
    unexpectedReplacement: false,
    beforeRead: () => {},
  };
  const writes: {
    method: string;
    path: string;
    body: Record<string, unknown>;
    date: string | null;
  }[] = [];
  const reads: string[] = [];
  function access() {
    const license = {
      fullPath: data.fullPath,
      approvals: { available: data.available },
      multiple: { available: data.multiple },
    };
    const subject = {
      id: `gid://gitlab/${root ? 'Group' : 'Project'}/${scope.id}`,
      fullPath: data.fullPath,
      archived: data.archived,
      markedForDeletion: data.pending,
      userPermissions: { edit: data.editable, adminAllResources: data.admin },
      maxAccessLevel: { integerValue: data.level },
      ...(root ? { parent: data.parent ? { id: 'x' } : null } : license),
    };
    return Response.json({
      data: {
        currentUser: { id: data.actor },
        subject,
        ...(root && { license }),
      },
    });
  }
  function read(path: string) {
    reads.push(path);
    data.beforeRead();
    if (data.afterWrite && data.failAfterWrite)
      return Response.json({}, { status: 403 });
    if (path === `${base}/merge_request_approval_setting`)
      return Response.json(data.settings);
    if (path === `${base}/approval_rules`)
      return data.disabled
        ? Response.json({}, { status: 404 })
        : Response.json(data.rules);
    if (path === '/projects/7/approval_rules/51')
      return Response.json(data.wrongRule ? row(52) : data.rules[0], {
        headers: { date: 'Wed, 30 Dec 2026 12:00:00 GMT' },
      });
    if (path === '/projects/7/members/all' || path === '/groups/27/members')
      return Response.json(data.users);
    if (path === '/groups/11') return Response.json(data.groups[0] ?? {});
    if (path === '/projects/7/groups' || path === '/groups')
      return Response.json(data.groups);
    if (path === '/projects/7/protected_branches')
      return Response.json(data.branches);
    throw new Error(`Unexpected path ${path}`);
  }
  function writeRule(
    method: string,
    body: {
      name: string;
      approvals_required: number;
      applies_to_all_protected_branches: boolean;
      protected_branch_ids?: number[];
    },
  ) {
    if (method === 'DELETE') {
      if (!data.ignore) data.rules = [];
      return new Response(null, { status: 204 });
    }
    const next = {
      ...row(method === 'POST' ? 52 : 51),
      name: body.name,
      approvals_required: body.approvals_required,
      applies_to_all_protected_branches:
        root || body.applies_to_all_protected_branches,
      protected_branches:
        root || body.protected_branch_ids?.length ? [branch] : [],
    };
    if (!data.ignore)
      data.rules =
        method === 'POST' && !data.unexpectedReplacement
          ? [...data.rules, next]
          : [next];
    return Response.json(next, { status: method === 'POST' ? 201 : 200 });
  }
  function write(
    path: string,
    method: string,
    body: Parameters<typeof writeRule>[1],
    init: RequestInit,
  ) {
    writes.push({
      method,
      path,
      body,
      date: new Headers(init.headers).get('If-Unmodified-Since'),
    });
    data.afterWrite = true;
    if (data.writeStatus)
      return Response.json({}, { status: data.writeStatus });
    if (path.endsWith('/merge_request_approval_setting')) {
      const result = { ...data.settings };
      for (const [key, value] of Object.entries(body))
        result[key] = setting(!!value);
      if ('require_reauthentication_to_approve' in body)
        result.require_password_to_approve =
          result.require_reauthentication_to_approve;
      if (!data.ignore) data.settings = result;
      return Response.json(result);
    }
    return writeRule(method, body);
  }
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const link = new URL(url, 'https://git.example');
    if (link.pathname.endsWith('/api/graphql')) return access();
    const path = link.pathname.split('/api/v4').at(-1)!;
    const method = init.method ?? 'GET';
    if (method === 'GET') return read(path);
    return write(path, method, JSON.parse(String(init.body ?? '{}')), init);
  });
  vi.stubGlobal('fetch', fetch);
  return { data, reads, writes, fetch };
}
