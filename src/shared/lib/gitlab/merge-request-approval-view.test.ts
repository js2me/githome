import { describe, expect, it } from 'vitest';
import { buildMergeRequestApprovalView } from './merge-request-approval-view';

describe('buildMergeRequestApprovalView', () => {
  it.each([true, false, undefined])(
    'uses GitLab approval permission %s even when approval is optional',
    (permission) => {
      const view = buildMergeRequestApprovalView(
        1,
        { approvals_required: 0, user_can_approve: permission },
        [],
      );

      expect(view.approvals_available).toBe(true);
      expect(view.current_user_can_approve).toBe(permission === true);
      expect(view.current_user_approved).toBe(false);
    },
  );

  it('keeps the current approval revocable when GitLab disallows a new one', () => {
    const view = buildMergeRequestApprovalView(
      null,
      { user_can_approve: false, user_has_approved: true },
      [],
    );

    expect(view.current_user_can_approve).toBe(false);
    expect(view.current_user_approved).toBe(true);
  });

  it('falls back to the approver list if GitLab omits the current-user status', () => {
    const view = buildMergeRequestApprovalView(
      1,
      {
        approved_by: [
          {
            user: { id: 1, name: 'Reviewer', username: 'reviewer' },
            approved_at: '2026-11-30T12:00:00Z',
          },
        ],
      },
      [],
    );

    expect(view.current_user_approved).toBe(true);
  });

  it('does not infer approval permission when approvals are unavailable', () => {
    const view = buildMergeRequestApprovalView(1, null, []);

    expect(view.approvals_available).toBe(false);
    expect(view.current_user_can_approve).toBe(false);
    expect(view.current_user_approved).toBe(false);
  });
});
