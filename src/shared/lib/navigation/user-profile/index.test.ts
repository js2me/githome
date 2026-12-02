import { describe, expect, it } from 'vitest';
import { accountLocation } from '../account-location';
import { parseUserReference, userProfileHref } from './index';

describe('GitLab user profile navigation', () => {
  it('binds a profile to its source account without inheriting page filters', () => {
    const href = userProfileHref('gitlab + beta', {
      id: 42,
      username: 'alice',
    });
    const url = new URL(href!, 'https://app.test');
    expect(url.pathname).toBe('/users/42');
    expect(accountLocation(url)).toEqual({
      id: 'gitlab + beta',
      kind: 'gitlab',
    });
  });

  it('distinguishes a numeric username from a user ID', () => {
    expect(userProfileHref('gitlab', { username: '42' })).toBe(
      '/users/@42?account=gitlab',
    );
    expect(parseUserReference('@42')).toEqual({ username: '42' });
    expect(parseUserReference('42')).toEqual({ id: 42 });
  });

  it('does not link users without valid identities or accounts', () => {
    expect(userProfileHref('gitlab', { username: '..' })).toBeUndefined();
    expect(
      userProfileHref('gitlab', { username: 'name/other' }),
    ).toBeUndefined();
    expect(userProfileHref(undefined, { id: 42 })).toBeUndefined();
    expect(parseUserReference('9007199254740993')).toBeUndefined();
  });
});
