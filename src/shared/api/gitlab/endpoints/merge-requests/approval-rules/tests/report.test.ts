import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchApprovers } from '../candidates';
import { normalize } from '../normalize';
import { hasDefaults, mayManage } from '../report';
import {
  approvals,
  group,
  other,
  people,
  person,
  raw,
  rules,
  setup,
  state,
  teams,
} from './fixture';

afterEach(() => vi.unstubAllGlobals());

describe('approval summary', () => {
  it('reads the report on demand in two requests even for hundreds of rules', async () => {
    const { active, summary, view, fetch } = setup();
    active.rules = Array.from({ length: 201 }, (_, i) => ({
      ...raw,
      id: i + 1,
    }));
    summary.approvals_left = 3;
    summary.approvals_required = 4;
    const data = await view();
    expect(data.rules).toHaveLength(201);
    expect(data.left).toBe(3);
    expect(data.required).toBe(4);
    expect(data.approvedBy.map((item) => item.id)).toEqual([22]);
    expect(
      fetch.mock.calls.map(([url]) => url.split('/api/v4')[1]).sort(),
    ).toEqual([state, approvals].sort());
    expect(
      fetch.mock.calls.every(([, init]) => init.cache === 'no-store'),
    ).toBe(true);
  });
  it('preserves server decisions that cannot be reconstructed by comparing counts', async () => {
    const { item, view, summary } = setup();
    item.approved = true;
    Object.assign(summary, {
      invalid_approvers_rules: [
        { id: 4, name: raw.name, rule_type: 'regular' },
      ],
    });
    expect((await view()).rules[0]).toMatchObject({
      count: 1,
      required: 2,
      approved: true,
      invalid: true,
    });
  });
  it('never assigns people to a hidden group or retains its data', async () => {
    const { view, item } = setup();
    item.contains_hidden_groups = true;
    const rule = (await view()).rules[0];
    expect(rule).toMatchObject({
      hidden: true,
      editable: false,
      eligible: [],
      members: [],
      by: [],
    });
    expect(JSON.stringify(rule)).not.toMatch(/team\/review|jack|alice/);
  });
  it.each([403, 404])(
    'still shows overall approvals without rule access (%s)',
    async (status) => {
      const { view, reads } = setup();
      reads[state] = new Response(null, { status });
      const report = await view();
      expect(report.approvedBy).toHaveLength(1);
      expect(report.available).toBe(false);
      expect(mayManage(report)).toBe(false);
    },
  );
  it('shows state without totals when the summary is unavailable', async () => {
    const { view, reads } = setup();
    reads[approvals] = new Response(null, { status: 403 });
    const report = await view();
    expect(report.rules).toHaveLength(1);
    expect(report.left).toBeUndefined();
    expect(mayManage(report)).toBe(false);
  });
  it.each(['id', 'iid', 'project_id'] as const)(
    'rejects another MR by %s',
    async (key) => {
      const { view, summary } = setup();
      summary[key] = 999;
      await expect(view()).rejects.toMatchObject({
        key: 'approvalRules.changed',
      });
    },
  );
  it.each([
    { rule_type: 'report_approver' },
    { rule_type: 'code_owner' },
    { rule_type: 'any_approver' },
    { rule_type: 'new_system_rule' },
    { source_rule: { approvals_required: 2 } },
    { overridden: true },
    { contains_hidden_groups: true },
    { source_rule: undefined },
    { overridden: undefined },
    { contains_hidden_groups: undefined },
    { users: undefined },
    { groups: undefined },
    { users: [person, person] },
    { groups: [{ id: 9, name: 'incomplete' }] },
    { code_owner: true },
    { report_type: 'scan_finding' },
    { inherited: true },
    { protected: true },
    { editable: false },
    { external: true },
    { approval_policy_rule_id: 51 },
    { approval_project_rule_id: 16 },
    { approval_group_rule_id: 13 },
    { protected_branches: [{ name: 'main' }] },
    { applies_to_all_protected_branches: true },
    { locked: true },
    { section: 'Backend' },
  ])('never edits a system, inherited or incomplete rule %o', (patch) => {
    expect(normalize({ ...raw, ...patch }, true).editable).toBe(false);
  });
  it('labels source rules and their original minimum', () => {
    const rule = normalize(
      { ...raw, source_rule: { approvals_required: 4 }, overridden: true },
      true,
    );
    expect(rule).toMatchObject({
      origin: 'project',
      projectMinimum: 4,
      required: 2,
      editable: false,
    });
  });
  it('blocks the first override when doing so would replace project-level rules', async () => {
    const { active, view, manage, fetch } = setup();
    active.approval_rules_overwritten = false;
    expect(hasDefaults(await view())).toBe(true);
    await expect(manage()).rejects.toMatchObject({
      key: 'approvalRules.denied',
    });
    expect(fetch.mock.calls.some(([url]) => url.includes(rules))).toBe(false);
  });
});

describe('MR-only authority', () => {
  it.each([
    [30, 21, true],
    [30, 40, true],
    [30, 22, false],
    [20, 21, false],
    [40, 22, true],
    [50, 22, true],
  ] as const)(
    'checks effective role %s and MR association of user %s',
    async (level, user, allowed) => {
      const { model, permission, manage } = setup();
      model.permissions.project_access.access_level = level;
      permission.currentUser.id = `gid://gitlab/User/${user}`;
      if (allowed) expect((await manage()).access.editable).toEqual([4]);
      else
        await expect(manage()).rejects.toMatchObject({
          key: 'approvalRules.denied',
        });
    },
  );
  it('requires effective update permission even for an administrator', async () => {
    const { model, permission, manage } = setup();
    model.permissions.project_access.access_level = 0;
    permission.project.userPermissions.adminAllResources = true;
    expect((await manage()).access.admin).toBe(true);
    permission.project.mergeRequest.userPermissions.updateMergeRequest = false;
    await expect(manage()).rejects.toMatchObject({
      key: 'approvalRules.denied',
    });
  });
  it('only enables edits backed by a local record on a matching approval_rules page', async () => {
    const { manage, reads, item } = setup();
    reads[rules] = Response.json([{ ...raw, id: 9 }], {
      headers: { 'X-Page': '1', 'X-Next-Page': '2' },
    });
    reads[`${rules}?page=2`] = [item];
    expect((await manage()).access.editable).toEqual([item.id]);
    reads[`${rules}?page=2`] = [{ ...item, contains_hidden_groups: true }];
    expect((await manage()).access.editable).toEqual([]);
  });
  it('never offers creation under a single-rule license', async () => {
    const { manage, summary } = setup();
    summary.multiple_approval_rules_available = false;
    expect((await manage()).access.add).toBe(false);
  });
  it('blocks creation when effective rules are missing from the MR list', async () => {
    const { manage, reads } = setup();
    reads[rules] = [];
    expect((await manage()).access).toMatchObject({ add: false, editable: [] });
  });
  it('allows a first ordinary rule if the MR has no defaults or existing local rules', async () => {
    const { active, reads, manage } = setup();
    active.rules = [];
    active.approval_rules_overwritten = false;
    reads[rules] = [];
    expect((await manage()).access.add).toBe(true);
    reads[rules] = [raw];
    expect((await manage()).access.add).toBe(false);
  });
  it('excludes the author and non-eligible members and requests visible groups only', async () => {
    const { manage, reads, scope, signal, fetch } = setup();
    const { access } = await manage();
    reads[people] = [
      person,
      other,
      { ...other, id: 21 },
      { ...other, id: 24, state: 'blocked' },
      { ...other, id: 25, access_level: 20 },
    ];
    const users = await searchApprovers(
      scope,
      access,
      'user',
      ' @alice ',
      signal,
    );
    expect(users.map((item) => item.id)).toEqual([22, 23]);
    expect(fetch.mock.calls.at(-1)?.[0]).toContain('query=alice');
    reads[teams] = [group];
    const groups = await searchApprovers(
      scope,
      access,
      'group',
      'review',
      signal,
    );
    expect(groups).toEqual([
      { id: 9, name: 'Team', path: 'team/review', kind: 'group' },
    ]);
    expect(fetch.mock.calls.at(-1)?.[0]).toContain('shared_visible_only=true');
  });
});
