import { vi } from 'vitest';
import { manageRules } from '../access';
import type { Operation, Scope } from '../contracts';
import type { RawRule } from '../normalize';
import { readReport } from '../report';
import { saveRule } from '../save';

export const project = '/projects/77';
export const mr = `${project}/merge_requests/7`;
export const state = `${mr}/approval_state`;
export const approvals = `${mr}/approvals`;
export const rules = `${mr}/approval_rules`;
export const settings = `${project}/approvals`;
export const people = `${project}/members/all`;
export const teams = `${project}/groups`;
export const sha = 'a'.repeat(40);
export const person = {
  id: 22,
  name: 'Alice',
  username: 'alice',
  access_level: 30,
  state: 'active',
};
export const other = {
  id: 23,
  name: 'Jack',
  username: 'jack',
  access_level: 30,
  state: 'active',
};
export const group = { id: 9, name: 'Team', full_path: 'team/review' };
export const raw: RawRule = {
  id: 4,
  name: 'UI',
  rule_type: 'regular',
  approvals_required: 2,
  contains_hidden_groups: false,
  overridden: false,
  source_rule: null,
  users: [person],
  groups: [group],
  eligible_approvers: [person, other],
  approved_by: [person],
  approved: false,
};
export const remove = {
  kind: 'delete',
  id: raw.id,
  confirmation: raw.name,
} as const;
export function setup() {
  const scope: Scope = {
    projectId: 77,
    projectPath: 'team/demo',
    iid: 7,
    id: 101,
    source: 'feature',
    target: 'main',
    sha,
    connection: {
      id: 'test',
      gitlabUrl: 'https://git.example',
      provider: 'gitlab',
      gitToken: 'private-fixture',
    },
  };
  const controller = new AbortController();
  const { signal } = controller;
  const item = structuredClone(raw);
  const permission = {
    currentUser: { id: 'gid://gitlab/User/21' },
    project: {
      id: 'gid://gitlab/Project/77',
      fullPath: 'team/demo',
      userPermissions: { adminAllResources: false },
      mergeRequest: {
        id: 'gid://gitlab/MergeRequest/101',
        diffHeadSha: sha,
        sourceBranch: 'feature',
        targetBranch: 'main',
        author: { id: 'gid://gitlab/User/21' },
        assignees: { nodes: [{ id: 'gid://gitlab/User/40' }] },
        userPermissions: { updateMergeRequest: true },
      },
    },
  };
  const model = {
    id: 77,
    path_with_namespace: 'team/demo',
    permissions: { project_access: { access_level: 40 } },
  };
  const summary = {
    id: 101,
    project_id: 77,
    iid: 7,
    state: 'opened',
    approved: false,
    approvals_required: 2,
    approvals_left: 1,
    approved_by: [{ user: person }],
    merge_request_approvers_available: true,
    multiple_approval_rules_available: true,
  };
  const config = {
    disable_overriding_approvers_per_merge_request: false,
    merge_requests_author_approval: false,
    merge_requests_disable_committers_approval: false,
  };
  const active = { approval_rules_overwritten: true, rules: [item] };
  const reads: Record<string, unknown> = {
    [project]: model,
    [state]: active,
    [approvals]: summary,
    [settings]: config,
    [people]: [person, other],
    [teams]: [group],
    [rules]: [item],
    [`${rules}/4`]: item,
  };
  const write = vi.fn(() => new Response(null, { status: 204 }));
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    if (url.endsWith('/api/graphql'))
      return Response.json({ data: permission });
    if (options.method && options.method !== 'GET') return write();
    const [path, query] = url.split('/api/v4')[1].split('?');
    const page = new URLSearchParams(query).get('page');
    const result = reads[page && page !== '1' ? `${path}?page=${page}` : path];
    if (result instanceof Response) return result.clone();
    return Response.json(result);
  });
  vi.stubGlobal('fetch', fetch);
  const view = () => readReport(scope, signal);
  const manage = async () => manageRules(scope, await view(), signal);
  return {
    scope,
    signal,
    controller,
    item,
    permission,
    model,
    summary,
    config,
    active,
    reads,
    fetch,
    write,
    view,
    manage,
  };
}
export async function ready() {
  const api = setup();
  const management = await api.manage();
  const { members } = management.report.rules[0];
  api.fetch.mockClear();
  const update = {
    kind: 'edit' as const,
    id: raw.id,
    fields: { name: 'Updated', required: 2, members },
    confirm: false,
  };
  const save = (operation: Operation, current?: () => boolean) =>
    saveRule(api.scope, management, operation, api.signal, current);
  return { ...api, management, update, save };
}
