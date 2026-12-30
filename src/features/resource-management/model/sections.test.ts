import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  manageResource,
  type Resource,
} from '@/shared/api/gitlab/endpoints/projects/management';
import {
  blockedByDeletion,
  getManagementAccess,
} from '@/shared/api/gitlab/endpoints/projects/management-access';
import {
  actionFor,
  choices,
  sectionFor,
  sections,
  showPushRules,
} from './sections';

const project: Resource = {
  id: 1,
  kind: 'projects',
  name: 'Demo',
  path: 'demo',
  description: '',
  visibility: 'private',
  fullPath: 'team/demo',
  pending: false,
};

describe('GitLab settings navigation', () => {
  it('separates inherited protection from branch defaults and requires a verified top-level group', () => {
    const group = {
      ...project,
      kind: 'groups',
      fullPath: 'team',
      parent_id: null,
    } as const;
    const permissions = { edit: true };
    expect(sections(group, permissions)).toContain('groupProtection');
    expect(sectionFor('groupProtection')).toBe('groupProtection');
    expect(actionFor('groupProtection')).toBeUndefined();
    expect(sections(group)).not.toContain('groupProtection');
    expect(sections(group, { edit: false })).not.toContain('groupProtection');
    for (const resource of [
      project,
      { ...group, parent_id: 22 },
      { ...group, fullPath: 'parent/team' },
      { ...group, archived: true },
      { ...group, pending: true },
    ]) {
      expect(sections(resource, permissions)).not.toContain('groupProtection');
    }
  });
  it.each(['projects', 'groups'] as const)(
    'only manages avatars of editable active %s',
    (kind) => {
      const resource = { ...project, kind, avatar_url: null };
      const edit = { edit: true };
      expect(sections(resource, edit).slice(0, 2)).toEqual(['edit', 'avatar']);
      expect(sectionFor('avatar')).toBe('avatar');
      expect(actionFor('avatar')).toBeUndefined();
      expect(sections(resource)).not.toContain('avatar');
      expect(sections({ ...project, kind }, edit)).not.toContain('avatar');
      expect(sections(resource, { edit: false })).not.toContain('avatar');
      expect(sections({ ...resource, archived: true }, edit)).not.toContain(
        'avatar',
      );
      expect(sections({ ...resource, pending: true }, edit)).not.toContain(
        'avatar',
      );
      expect(
        sections(resource, { ...edit, parentDeletion: true }),
      ).not.toContain('avatar');
    },
  );
  it('keeps personal and explicitly granted actions without offering unavailable writes', () => {
    const access = {
      edit: false,
      archive: false,
      delete: false,
      transfer: false,
      fork: false,
      starred: true,
    };
    expect(choices(project, access)).toEqual(['unstar']);
    expect(sections(project, access)).toEqual(['actions']);
    expect(
      choices(project, { ...access, starred: false, mirrors: true }),
    ).toEqual(['star', 'mirrors', 'pull']);
    const group = { ...project, kind: 'groups' } as const;
    expect(
      choices(group, { ...access, createProject: true, createGroup: false }),
    ).toEqual(['createProject', 'importProject']);
    expect(
      choices(group, { ...access, createProject: false, createGroup: false }),
    ).toEqual([]);
  });

  it('only shows supported fields, including false toggles and empty templates', () => {
    expect(sections(project)).toEqual([
      'edit',
      'actions',
      'export',
      'mirrors',
      'pull',
      'danger',
    ]);
    expect(
      sections({
        ...project,
        only_allow_merge_if_pipeline_succeeds: false,
        request_access_enabled: false,
        ci_config_path: null,
        issues_template: null,
      }),
    ).toEqual([
      'edit',
      'merge',
      'access',
      'automation',
      'templates',
      'actions',
      'export',
      'mirrors',
      'pull',
      'danger',
    ]);
    expect(actionFor('templates')).toBe('edit');
  });

  it('isolates confirmation steps and never submits a navigation page', () => {
    expect(
      choices(project).filter((choice) => sectionFor(choice) === 'danger'),
    ).toEqual(['archive', 'transfer', 'delete']);
    expect(actionFor('danger')).toBeUndefined();
    expect(actionFor('actions')).toBeUndefined();
  });

  it('keeps creation available for active groups and blocks unavailable actions', () => {
    const group = {
      ...project,
      kind: 'groups',
      project_creation_level: 'maintainer',
    } as const;
    expect(sections(group)).toEqual([
      'edit',
      'access',
      'actions',
      'export',
      'danger',
    ]);
    expect(
      choices(group).filter((choice) => sectionFor(choice) === 'actions'),
    ).toEqual(['createProject', 'createGroup', 'importProject', 'importGroup']);
    expect(choices({ ...group, archived: true })).toEqual([
      'unarchive',
      'delete',
      'export',
    ]);
    expect(choices({ ...group, pending: true })).toEqual(['restore']);
    expect(choices({ ...project, pending: true })).toEqual(['restore']);
  });

  it.each(['projects', 'groups'] as const)(
    'blocks child %s until restoration of their parent and rechecks the hierarchy',
    async (kind) => {
      const connection = {
        id: 'test',
        gitlabUrl: 'https://gitlab.example',
        gitToken: 'fixture',
      };
      const signal = new AbortController().signal;
      const child = { ...project, kind };
      const parent = {
        ...project,
        id: 2,
        kind: 'groups',
        path: 'team',
        fullPath: 'team',
        pending: true,
        deletionMark: '2026-12-20',
      } as const;
      let pending = true;
      const fetch = vi.fn(async (url: string, init: RequestInit) => {
        if (url.endsWith('/api/graphql')) {
          return Response.json({
            data: {
              subject: {
                id: `gid://gitlab/${kind === 'projects' ? 'Project' : 'Group'}/1`,
                userPermissions: {
                  delete: true,
                  edit: true,
                  createProject: true,
                },
                markedForDeletion: pending,
                isSelfDeletionScheduled: false,
                isSelfDeletionInProgress: false,
              },
            },
          });
        }
        if (url.endsWith('/groups/2/restore') && init.method === 'POST')
          pending = false;
        return Response.json({
          id: 2,
          full_path: 'team',
          marked_for_deletion_on: pending ? parent.deletionMark : null,
        });
      });
      vi.stubGlobal('fetch', fetch);
      onTestFinished(() => {
        vi.unstubAllGlobals();
      });
      const before = await getManagementAccess(connection, child, signal);
      expect(before.parentDeletion).toBe(true);
      expect(blockedByDeletion(before)).toBe(true);
      expect(choices(child, before)).toEqual([]);
      expect(sections(child, before)).toEqual([]);
      await manageResource(connection, parent, 'restore', {}, '', signal);
      const after = await getManagementAccess(connection, child, signal);
      expect(blockedByDeletion(after)).toBe(false);
      expect(choices(child, after)).toContain('edit');
      expect(choices(child, after)).toContain('delete');
      expect(choices(child, after)).not.toContain('restore');
      if (kind === 'groups')
        expect(choices(child, after)).toContain('createProject');
    },
  );
  it('never treats a deletion in progress or stale REST object as active', () => {
    expect(choices(project, { deletionInProgress: true })).toEqual([]);
    expect(choices(project, { selfDeletionScheduled: true })).toEqual([]);
    expect(
      choices({ ...project, pending: true }, { selfDeletionScheduled: false }),
    ).toEqual([]);
  });
});

it('offers push rules to group maintainers without changeGroup or unrelated actions', () => {
  const group = { ...project, kind: 'groups' } as const;
  const access = {
    edit: false,
    delete: false,
    archive: false,
    transfer: false,
    createProject: false,
    createGroup: false,
    pushRules: true,
  };
  expect(choices(group, access)).toEqual([]);
  expect(sections(group, access)).toEqual(['actions']);
  expect(showPushRules(group, access)).toBe(true);
  expect(showPushRules(project, access)).toBe(true);
  expect(showPushRules(undefined, access)).toBe(false);
  expect(showPushRules(project, {})).toBe(false);
  for (const item of [group, project]) {
    expect(showPushRules({ ...item, archived: true }, access)).toBe(false);
    expect(showPushRules({ ...item, pending: true }, access)).toBe(false);
    expect(showPushRules(item, { ...access, parentDeletion: true })).toBe(
      false,
    );
    expect(showPushRules(item, { ...access, deletionInProgress: true })).toBe(
      false,
    );
  }
});
