import { expect, it } from 'vitest';
import { canCreateMergeRequest, requestPermissions } from './permissions';

const mr = {
  id: 1,
  iid: 1,
  state: 'opened',
  title: 'Example',
  web_url: '',
  updated_at: '',
  source_branch: 'feature',
  target_branch: 'main',
  source_project_id: 1,
  author: { id: 2 },
  assignees: [{ id: 3 }],
};
const guest = {
  id: 1,
  name: 'app',
  path_with_namespace: 'team/app',
  web_url: '',
  permissions: { project_access: { access_level: 10 } },
};

it('hides MR creation for read-only repositories but respects inherited and custom project roles', () => {
  const developer = {
    ...guest,
    permissions: { ...guest.permissions, group_access: { access_level: 30 } },
  };
  expect(canCreateMergeRequest(developer)).toBe(true);
  for (const resource of [
    guest,
    { ...developer, archived: true },
    { ...developer, merge_requests_enabled: false },
    { ...developer, merge_requests_access_level: 'disabled' },
    { ...developer, repository_access_level: 'disabled' },
    { ...developer, marked_for_deletion_on: '2026-12-01' },
  ])
    expect(canCreateMergeRequest(resource)).toBe(false);
  expect(canCreateMergeRequest({ ...guest, permissions: undefined })).toBe(
    true,
  );
  expect(
    canCreateMergeRequest({
      ...guest,
      permissions: { project_access: { access_level: 10, member_role_id: 9 } },
    }),
  ).toBe(true);
});

it('keeps edit permission for an author or assignee without exposing administrative actions', () => {
  expect(requestPermissions(guest, mr, 4)).toMatchObject({
    update: false,
    manage: false,
    pushSource: false,
    pipeline: false,
    remove: false,
  });
  for (const user of [2, 3]) {
    expect(requestPermissions(guest, mr, user)).toMatchObject({
      update: true,
      manage: false,
      remove: false,
    });
  }
});

it('uses the highest inherited access level and effective GitLab permissions', () => {
  const inherited = {
    ...guest,
    permissions: { ...guest.permissions, group_access: { access_level: 50 } },
  };
  expect(
    requestPermissions(inherited, mr, 4, { canPushSource: false }),
  ).toMatchObject({
    update: true,
    pushSource: false,
    remove: true,
  });
  expect(
    requestPermissions(guest, mr, 4, { isAdministrator: true }).remove,
  ).toBe(true);
  expect(
    requestPermissions(guest, mr, 4, { canManage: true, canUpdate: true }),
  ).toMatchObject({
    update: true,
    manage: true,
    remove: false,
  });
  expect(requestPermissions(guest, mr, 2, { canUpdate: false }).update).toBe(
    false,
  );
  expect(
    requestPermissions(inherited, mr, 4, {
      canPushCode: true,
      canRevert: false,
      canCherryPick: true,
      canUploadFile: false,
    }),
  ).toMatchObject({ revert: false, cherryPick: true, uploadFile: false });
});

it('requires both source push and target MR update for conflict resolution', () => {
  const fork = { ...mr, source_project_id: 2 };
  for (const canUpdate of [false, true]) {
    for (const canPushSource of [false, true]) {
      expect(
        requestPermissions(guest, fork, 4, { canUpdate, canPushSource })
          .resolveConflicts,
      ).toBe(canUpdate && canPushSource);
    }
  }
  expect(
    requestPermissions({ ...guest, archived: true }, fork, 4, {
      isAdministrator: true,
      canUpdate: true,
      canManage: true,
      canPushSource: true,
    }),
  ).toMatchObject({
    update: false,
    manage: false,
    remove: false,
    pushSource: false,
    resolveConflicts: false,
  });
});

it('keeps actions available for unknown or custom grants, including unverified forks', () => {
  const custom = {
    ...guest,
    permissions: { project_access: { access_level: 10, member_role_id: 9 } },
  };
  for (const project of [undefined, custom]) {
    expect(requestPermissions(project, mr, 4)).toMatchObject({
      update: true,
      manage: true,
      pushSource: true,
      pipeline: true,
      remove: true,
    });
  }
  expect(
    requestPermissions(guest, { ...mr, source_project_id: 2 }, 4).pushSource,
  ).toBe(true);
  expect(
    requestPermissions(guest, { ...mr, source_project_id: null }, 2).pushSource,
  ).toBe(false);
});
