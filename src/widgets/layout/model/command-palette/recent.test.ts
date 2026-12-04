import { describe, expect, it, vi } from 'vitest';
import { readRecentTargets, rememberRecentTarget } from './recent';

vi.mock('@/shared/lib/storage', () => ({
  appStorage: { key: (_key: string, value: unknown) => ({ value }) },
}));

describe('command palette history', () => {
  it('keeps a project and its MR distinct, updates revisits and isolates accounts', () => {
    const alpha = {
      account: 'alpha',
      projectId: 1,
      title: 'Repository',
      path: 'group/repo',
      openedAt: 1,
    };
    const request = { ...alpha, iid: 42, title: 'Review this', openedAt: 2 };
    rememberRecentTarget(alpha);
    rememberRecentTarget(request);
    rememberRecentTarget({
      ...request,
      account: 'beta',
      title: 'Other account',
    });
    rememberRecentTarget({
      ...alpha,
      title: 'Renamed repository',
      openedAt: 3,
    });

    expect(readRecentTargets('alpha')).toEqual([
      { ...alpha, title: 'Renamed repository', openedAt: 3 },
      request,
    ]);
    expect(readRecentTargets('beta')).toEqual([
      { ...request, account: 'beta', title: 'Other account' },
    ]);
    expect(readRecentTargets(null)).toEqual([]);
  });
});
