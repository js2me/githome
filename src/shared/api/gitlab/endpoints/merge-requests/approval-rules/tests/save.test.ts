import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Fields, Operation } from '../contracts';
import { needsConfirmation, validFields } from '../save';
import {
  group,
  other,
  people,
  person,
  raw,
  ready,
  remove,
  rules,
  settings,
  teams,
} from './fixture';

afterEach(() => vi.unstubAllGlobals());

describe('ordinary MR rules', () => {
  it('PUT sends all explicitly selected users and groups without expanding group membership', async () => {
    const { write, save, update, fetch } = await ready();
    write.mockReturnValueOnce(Response.json({ ...raw, name: 'Updated' }));
    await save(update);
    expect(write).toHaveBeenCalledOnce();
    const [url, options] = fetch.mock.calls.at(-1)!;
    expect(url.endsWith(`/api/v4${rules}/4`)).toBe(true);
    expect(options).toMatchObject({
      method: 'PUT',
      cache: 'no-store',
      redirect: 'error',
    });
    expect(JSON.parse(String(options.body))).toEqual({
      name: 'Updated',
      approvals_required: 2,
      user_ids: [22],
      group_ids: [9],
    });
    expect(new Headers(options.headers).get('private-token')).toBe(
      'private-fixture',
    );
    expect(fetch.mock.calls.some(([url]) => url.includes('user_ids=22'))).toBe(
      true,
    );
    expect(fetch.mock.calls.at(-2)?.[0]).toBe(url);
  });
  it('POST creates a new local rule without copying a project rule or modifying any project settings', async () => {
    const { write, save, update, fetch } = await ready();
    write.mockReturnValueOnce(
      Response.json({ ...raw, id: 5, name: 'New rule' }, { status: 201 }),
    );
    await save({
      kind: 'create',
      fields: { ...update.fields, name: 'New rule' },
      confirm: false,
    });
    expect(write).toHaveBeenCalledOnce();
    const [url, options] = fetch.mock.calls.at(-1)!;
    expect(url.endsWith(`/api/v4${rules}`)).toBe(true);
    expect(options.method).toBe('POST');
    expect(JSON.parse(String(options.body))).toEqual({
      name: 'New rule',
      approvals_required: 2,
      user_ids: [22],
      group_ids: [9],
    });
  });
  it('DELETE requires a precise rule name and sends one deletion to the matching MR', async () => {
    const { write, save, fetch } = await ready();
    await expect(save({ ...remove, confirmation: 'UI ' })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    await save(remove);
    expect(write).toHaveBeenCalledOnce();
    const [url, options] = fetch.mock.calls.at(-1)!;
    expect(url.endsWith(`/api/v4${rules}/4`)).toBe(true);
    expect(options.method).toBe('DELETE');
    expect(options.body).toBeUndefined();
  });
  it('requires specific confirmation for optional rules, a lower threshold or removed approvers', async () => {
    const { save, management, update, write, fetch } = await ready();
    const rule = management.report.rules[0];
    const lower = { ...update.fields, required: 1 };
    const withoutGroup = {
      ...lower,
      members: lower.members.filter((item) => item.kind === 'user'),
    };
    expect(needsConfirmation({ ...lower, required: 0 })).toBe(true);
    expect(needsConfirmation(lower, rule)).toBe(true);
    expect(needsConfirmation({ ...withoutGroup, required: 2 }, rule)).toBe(
      true,
    );
    await expect(save({ ...update, fields: withoutGroup })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    write.mockReturnValueOnce(
      Response.json({
        ...raw,
        name: 'Updated',
        approvals_required: 1,
        groups: [],
      }),
    );
    await save({ ...update, fields: withoutGroup, confirm: true });
    expect(JSON.parse(String(fetch.mock.calls.at(-1)?.[1].body))).toEqual({
      name: 'Updated',
      approvals_required: 1,
      user_ids: [22],
      group_ids: [],
    });
  });
  it('rejects empty, duplicate, malformed and under-provisioned memberships', async () => {
    const { save, update, fetch } = await ready();
    const { members } = update.fields;
    const refused: Fields[] = [
      { ...update.fields, name: ' ' },
      { ...update.fields, name: 'x'.repeat(1025) },
      { ...update.fields, required: 101 },
      { ...update.fields, required: -1 },
      { ...update.fields, required: 1.1 },
      { ...update.fields, members: [] },
      { ...update.fields, members: [members[0], members[0]] },
      { ...update.fields, members: [members[0]] },
      { ...update.fields, members: [{ ...members[1], id: 0 }] },
    ];
    for (const fields of refused) {
      expect(validFields(fields)).toBe(false);
      await expect(
        save({ ...update, fields, confirm: true }),
      ).rejects.toThrow();
    }
    await expect(
      save({ ...update, fields: { ...update.fields, name: raw.name } }),
    ).rejects.toMatchObject({ key: 'approvalRules.unchanged' });
    await expect(
      save({
        kind: 'create',
        fields: { ...update.fields, name: raw.name },
        confirm: false,
      }),
    ).rejects.toMatchObject({ key: 'approvalRules.duplicate' });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('uses one membership request for multiple approvers and never sends remove_hidden_groups', async () => {
    const { update, write, save, fetch } = await ready();
    update.fields.members = [
      ...update.fields.members,
      { id: 23, kind: 'user', name: other.name, path: other.username },
    ];
    write.mockReturnValueOnce(
      Response.json({ ...raw, name: 'Updated', users: [person, other] }),
    );
    await save(update);
    expect(
      fetch.mock.calls.filter(([url]) => url.includes(people)),
    ).toHaveLength(1);
    expect(String(fetch.mock.calls.at(-1)?.[1].body)).not.toContain(
      'remove_hidden_groups',
    );
  });
});

describe('preflight and ambiguous results', () => {
  it.each([
    'license',
    'project settings',
    'hidden settings',
    'scope',
    'role',
    'actor',
    'canUpdate',
    'archive',
    'project transfer',
    'MR closed',
    'SHA',
    'target',
    'other access',
  ])('performs no write after changing %s', async (change) => {
    const { permission, summary, model, config, reads, save, update, write } =
      await ready();
    const request = permission.project.mergeRequest;
    if (change === 'license') summary.merge_request_approvers_available = false;
    if (change === 'project settings')
      config.disable_overriding_approvers_per_merge_request = true;
    if (change === 'hidden settings')
      reads[settings] = new Response(null, { status: 403 });
    if (change === 'scope') request.id = 'gid://gitlab/MergeRequest/99';
    if (change === 'role') model.permissions.project_access.access_level = 20;
    if (change === 'actor') permission.currentUser.id = 'gid://gitlab/User/40';
    if (change === 'canUpdate')
      request.userPermissions.updateMergeRequest = false;
    if (change === 'archive') Object.assign(model, { archived: true });
    if (change === 'project transfer')
      model.path_with_namespace = 'other/project';
    if (change === 'MR closed') summary.state = 'merged';
    if (change === 'SHA') request.diffHeadSha = 'c'.repeat(40);
    if (change === 'target') request.targetBranch = 'release';
    if (change === 'other access') config.merge_requests_author_approval = true;
    await expect(save(update)).rejects.toThrow();
    expect(write).not.toHaveBeenCalled();
  });
  it.each([
    'approver',
    'changed member',
    'hidden member',
    'hidden group',
    'group path',
    'details',
    'hidden details',
    'inherited list',
    'approvals',
  ])('preserves membership on stale %s', async (change) => {
    const { item, reads, save, update, write } = await ready();
    if (change === 'approver') item.users = [other];
    if (change === 'changed member')
      reads[people] = [{ ...person, access_level: 20 }];
    if (change === 'hidden member') reads[people] = [];
    if (change === 'hidden group') reads[teams] = [];
    if (change === 'group path')
      reads[teams] = [{ ...group, full_path: 'private/group' }];
    if (change === 'details') reads[`${rules}/4`] = { ...raw, name: 'Renamed' };
    if (change === 'hidden details')
      reads[`${rules}/4`] = { ...raw, contains_hidden_groups: true };
    if (change === 'inherited list')
      reads[rules] = [{ ...raw, source_rule: { approvals_required: 3 } }];
    if (change === 'approvals') item.approved_by = [other];
    await expect(save(update)).rejects.toThrow();
    expect(write).not.toHaveBeenCalled();
  });
  it.each([
    'cancel',
    'new account',
    'different MR',
    'draft changed',
    'mutated report',
    'navigation',
  ])('aborts before sending due to %s', async (change) => {
    const { controller, scope, save, update, management, write } =
      await ready();
    let current = true;
    const pending = save(update, () => current);
    if (change === 'cancel') controller.abort();
    if (change === 'new account') scope.connection.gitToken = 'different';
    if (change === 'different MR') scope.iid = 88;
    if (change === 'draft changed') update.fields.name = 'Replaced';
    if (change === 'mutated report')
      management.report.rules[0].name = 'Replaced';
    if (change === 'navigation') current = false;
    await expect(pending).rejects.toThrow();
    expect(write).not.toHaveBeenCalled();
  });
  it.each([
    [400, 'rejected'],
    [403, 'denied'],
    [404, 'changed'],
    [409, 'changed'],
    [412, 'changed'],
    [422, 'rejected'],
    [429, 'rejected'],
    [204, 'uncertain'],
    [500, 'uncertain'],
  ] as const)('never retries HTTP %s', async (status, key) => {
    const { write, save, update } = await ready();
    write.mockReturnValueOnce(new Response(null, { status }));
    await expect(save(update)).rejects.toMatchObject({
      key: `approvalRules.${key}`,
    });
    expect(write).toHaveBeenCalledOnce();
  });
  it.each([
    {},
    raw,
    { ...raw, id: 14, name: 'Updated' },
    { ...raw, groups: [], name: 'Updated' },
    { ...raw, users: [], name: 'Updated' },
    { ...raw, contains_hidden_groups: true, name: 'Updated' },
  ])('flags incomplete responses %o', async (body) => {
    const { write, save, update } = await ready();
    write.mockReturnValueOnce(Response.json(body));
    await expect(save(update)).rejects.toMatchObject({
      key: 'approvalRules.uncertain',
    });
    expect(write).toHaveBeenCalledOnce();
  });
  it('does not replay a deletion after a lost response', async () => {
    const { write, save } = await ready();
    write.mockImplementationOnce(() => {
      throw new Error('private server response');
    });
    const operation: Operation = { ...remove };
    await expect(save(operation)).rejects.toMatchObject({
      key: 'approvalRules.uncertain',
    });
    expect(write).toHaveBeenCalledOnce();
  });
});
