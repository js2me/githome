import { describe, expect, it } from 'vitest';
import { scheduleAccess } from './access';

const project = (role: number) => ({
  id: 12,
  name: 'Example',
  path_with_namespace: 'demo/example',
  web_url: 'https://gitlab.example/demo/example',
  permissions: { project_access: { access_level: role } },
});
const user = { id: 9, username: 'dev' };
const own = {
  id: 42,
  ref: 'main',
  description: 'Tests',
  active: true,
  cron: '0 0 * * *',
  cron_timezone: 'UTC',
  owner: user,
};
const other = { ...own, owner: { id: 10, username: 'other' } };

describe('pipeline schedule permissions', () => {
  it('keeps reporters and archived projects read-only, including owners', () => {
    for (const resource of [project(20), { ...project(50), archived: true }]) {
      expect(scheduleAccess(resource, user).save).toBe(false);
      expect(Object.values(scheduleAccess(resource, user, own))).not.toContain(
        true,
      );
      expect(
        Object.values(scheduleAccess(resource, user, other)),
      ).not.toContain(true);
    }
  });

  it('lets developers play, create and manage only their own schedules', () => {
    expect(scheduleAccess(project(30), user).save).toBe(true);
    expect(scheduleAccess(project(30), user, own)).toEqual({
      save: true,
      play: true,
      delete: true,
      take_ownership: false,
    });
    expect(scheduleAccess(project(30), user, other)).toEqual({
      save: false,
      play: true,
      delete: false,
      take_ownership: false,
    });
  });

  it('requires taking ownership before editing another developer’s schedule', () => {
    const resource = {
      ...project(20),
      permissions: { group_access: { access_level: 40 } },
    };
    expect(scheduleAccess(resource, user, other)).toEqual({
      save: false,
      play: true,
      delete: true,
      take_ownership: true,
    });
    expect(scheduleAccess(resource, user, own).take_ownership).toBe(false);
    expect(scheduleAccess(resource, undefined, own).save).toBe(false);
    expect(
      scheduleAccess(resource, user, {
        ...own,
        owner: { id: 8, username: user.username },
      }).save,
    ).toBe(false);
  });
});
