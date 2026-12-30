import { expect, it } from 'vitest';
import { TargetDraft } from './target';

const request = {
  id: 1,
  iid: 1,
  state: 'opened',
  title: 'Example',
  web_url: '',
  updated_at: '',
  source_branch: 'feature',
  target_branch: 'main',
  reviewers: [{ id: 1, name: 'Alice', username: 'alice' }],
  assignees: [
    { id: 2, name: 'Bob' },
    { id: 3, name: 'Carol' },
  ],
  labels: ['bug', 'docs'],
  milestone: { id: 4, title: 'Next' },
};

it('leaves unchanged metadata to GitLab even after removing and reselecting choices', () => {
  const draft = new TargetDraft(request);
  draft.select('reviewers', []);
  draft.select('milestone', []);
  draft.select('labels', []);
  draft.select('assignees', []);
  expect(draft.changes).toEqual({
    reviewer_ids: [],
    assignee_ids: [],
    labels: '',
    milestone_id: 0,
  });
  draft.select('reviewers', draft.initial.reviewers);
  draft.select('milestone', draft.initial.milestone);
  draft.select('labels', [...draft.initial.labels].reverse());
  draft.select('assignees', [...draft.initial.assignees].reverse());
  expect(draft.changes).toEqual({});
});

it('does not include defaults or cleared choices when creating a merge request', () => {
  const draft = new TargetDraft();
  draft.select('labels', [{ id: 'bug', name: 'bug' }]);
  draft.select('reviewers', [{ id: '2', name: 'Alice' }]);
  draft.select('labels', []);
  expect(draft.changes).toEqual({ reviewer_ids: [2] });
});
