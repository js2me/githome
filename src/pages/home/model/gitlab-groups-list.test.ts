import { describe, expect, it } from 'vitest';
import { groupNumber, isGroupScope, matchesGroup } from './gitlab-groups-list';

const entry = { id: 8, name: 'Backend', full_path: 'team/infra/backend' };

describe('GitLab group directory', () => {
  it('accepts only positive, exact group IDs', () => {
    expect(groupNumber('#8')).toBe(8);
    expect(groupNumber('723')).toBe(723);
    for (const value of [
      '0',
      '-2',
      '01',
      'group/1',
      '9e5',
      '#8-test',
      '#',
      '1.1',
      '9007199254740993',
    ]) {
      expect(groupNumber(value)).toBeUndefined();
    }
  });

  it('separates the scopes used by the project and group lists', () => {
    for (const id of ['owned', 'available', 'inactiveGroups', 'participating'])
      expect(isGroupScope(id)).toBe(true);
    for (const id of ['inactive', 'starred', 'member', null, [], {}])
      expect(isGroupScope(id)).toBe(false);
  });

  it('checks the namespace after GitLab matches the last path component', () => {
    expect(matchesGroup(entry, '/Infra/Back/', 'available')).toBe(true);
    expect(matchesGroup(entry, 'other/backend', 'available')).toBe(false);
    expect(matchesGroup({ ...entry, full_path: '' }, '', 'owned')).toBe(false);
    expect(matchesGroup({ ...entry, id: 0 }, '', 'owned')).toBe(false);
  });

  it.each([
    { archived: true },
    { marked_for_deletion_at: '2027-01-01' },
    { marked_for_deletion_on: '2027-01-01' },
  ])('keeps inactive groups in their own list for %o', (state) => {
    expect(matchesGroup({ ...entry, ...state }, '', 'participating')).toBe(
      false,
    );
    expect(matchesGroup({ ...entry, ...state }, '', 'inactiveGroups')).toBe(
      true,
    );
    expect(matchesGroup(entry, '', 'inactiveGroups')).toBe(false);
  });
});
