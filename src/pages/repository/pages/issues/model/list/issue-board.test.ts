import { describe, expect, it } from 'vitest';
import type { IssueFilters } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { issueLaneFilters, issueLanePatch, progressLabel } from './issue-board';

const filters: IssueFilters = {
  state: 'all',
  order_by: 'created_at',
  sort: 'desc',
  labels: 'bug',
};

describe('issue board lanes', () => {
  it('splits open issues using an existing workflow label and keeps active filters', () => {
    expect(issueLaneFilters(filters, 'open', true)).toMatchObject({
      state: 'opened',
      labels: 'bug',
      'not[labels]': progressLabel,
    });
    expect(issueLaneFilters(filters, 'progress', true)).toMatchObject({
      state: 'opened',
      labels: `bug,${progressLabel}`,
    });
    expect(issueLaneFilters(filters, 'closed', true)).toMatchObject({
      state: 'closed',
      labels: 'bug',
    });
    expect(
      issueLaneFilters(filters, 'open', false)['not[labels]'],
    ).toBeUndefined();
  });

  it('changes only the workflow label, leaving other labels intact', () => {
    expect(
      issueLanePatch('open', 'progress', { labels: ['bug'] }, true),
    ).toEqual({ add_labels: progressLabel });
    expect(
      issueLanePatch(
        'closed',
        'open',
        { labels: ['bug', progressLabel] },
        true,
      ),
    ).toEqual({
      state_event: 'reopen',
      remove_labels: progressLabel,
    });
    expect(
      issueLanePatch('progress', 'closed', { labels: [progressLabel] }, true),
    ).toEqual({ state_event: 'close' });
  });

  it('does not create a workflow label on projects without one', () => {
    expect(
      issueLanePatch('open', 'progress', { labels: [] }, false),
    ).toBeNull();
    expect(issueLanePatch('closed', 'open', { labels: [] }, false)).toEqual({
      state_event: 'reopen',
    });
  });
});
