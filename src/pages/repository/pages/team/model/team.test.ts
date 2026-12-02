import { describe, expect, it } from 'vitest';
import type { ProjectMember } from '@/shared/api/gitlab/endpoints/members/contracts';
import { editableEntry, teamEntries } from './team';

const member = (id: number, access_level: number): ProjectMember => ({
  id,
  access_level,
  name: `User ${id}`,
  username: `user-${id}`,
});

describe('repository membership sources', () => {
  it('keeps an editable direct role separate from the effective group role', () => {
    const direct = member(1, 10);
    const inherited = member(1, 30);
    const [assigned, group] = teamEntries([direct], [inherited, member(2, 20)]);
    expect(assigned).toEqual({ kind: 'direct', member: direct });
    expect(group).toEqual({ kind: 'indirect', member: inherited });
    expect(editableEntry(assigned, 40)).toEqual(assigned);
    expect(editableEntry(assigned, 30)).toBeNull();
    expect(editableEntry(group, 50)).toBeNull();
  });

  it('does not repeat an effective role when a named group already accounts for it', () => {
    const direct = member(1, 30);
    const inherited = member(1, 30);
    const source = {
      id: 'group-membership:1',
      member: inherited,
      group: { fullName: 'Parent', fullPath: 'parent' },
    };
    expect(teamEntries([direct], [inherited], [source])).toEqual([
      { kind: 'direct', member: direct },
      { kind: 'indirect', member: inherited, source },
    ]);
  });

  it('does not give a maintainer controls over members with a higher role', () => {
    const [owner] = teamEntries([member(1, 50)], []);
    expect(editableEntry(owner, 40)).toBeNull();
  });
});
