import { expect, it } from 'vitest';
import {
  request,
  thread,
} from '@/shared/api/gitlab/endpoints/merge-requests/suggestions/fixture';
import { collectSuggestions } from '@/shared/api/gitlab/endpoints/merge-requests/suggestions/list';
import type { MergeRequestDetailVM } from '../merge-request-detail';
import { SuggestionSelection } from './selection';
import { MergeRequestSuggestions } from './suggestions';

function snapshot() {
  return {
    identity: 'project',
    revision: 'head',
    request,
    items: collectSuggestions([thread(1), thread(2, 12), thread(3, 13)]),
  };
}
it('starts empty from the header, only preselects the focused note and detects conflicts as selections change', () => {
  const initial = snapshot();
  expect(new SuggestionSelection(initial).changes).toEqual([]);
  const review = new SuggestionSelection(initial, 202);
  expect(review.rows.map((item) => item.id)).toEqual([2, 1, 3]);
  expect(review.changes).toEqual([initial.items[1]]);
  expect(review.overlap).toBe(false);
  review.toggle(initial.items[2], true);
  expect(review.overlap).toBe(true);
  review.toggle(initial.items[1], false);
  expect(review.overlap).toBe(false);
  expect(review.changes).toEqual([initial.items[2]]);
  expect(new SuggestionSelection(initial).changes).toEqual([]);
});

it('does not choose between alternatives or include ineligible suggestions', () => {
  const initial = snapshot();
  initial.items[1].noteId = initial.items[0].noteId;
  initial.items[2].appliable = false;
  const review = new SuggestionSelection(initial, 201);
  expect(review.changes).toEqual([]);
  review.toggle(initial.items[2], true);
  expect(review.changes).toEqual([]);
  expect(new SuggestionSelection(initial, 203).changes).toEqual([]);
});

it('resets the target when a connection or MR changes and invalidates the preview on a new head or changed code', () => {
  const detail = {
    markdownScope: {
      connection: {
        id: 'abc',
        gitlabUrl: 'https://example.test',
        credentialsRevision: 1,
      },
      projectId: request.project_id,
    },
    parentViewModel: {
      projectId: request.project_id,
      mergeRequestIid: request.iid,
      mrInfo: {
        mergeRequestDetail: { ...request },
        draftReview: { saving: false },
      },
    },
    activityDiscussions: [thread()],
    merge: { isMerging: false },
  };
  const model = new MergeRequestSuggestions(
    detail as unknown as MergeRequestDetailVM,
  );
  const initial = model.snapshot!;
  const action = model.noteAction(205)!;
  expect(action.applied).toBe(false);
  action.open();
  expect(model.openedFor).toBe(205);
  model.close();
  expect(model.openedFor).toBeUndefined();
  detail.activityDiscussions[0].notes[0].suggestions[0].to_content = 'other';
  expect(model.snapshot?.revision).not.toBe(initial.revision);
  detail.activityDiscussions = [thread()];
  detail.parentViewModel.mrInfo.mergeRequestDetail.sha = 'd'.repeat(40);
  expect(model.snapshot?.revision).not.toBe(initial.revision);
  expect(model.snapshot?.identity).toBe(initial.identity);
  detail.markdownScope.connection.credentialsRevision++;
  expect(model.snapshot?.identity).not.toBe(initial.identity);
  detail.parentViewModel.mergeRequestIid++;
  expect(model.snapshot).toBeUndefined();
  model.open();
  expect(model.openedFor).toBeUndefined();
});
