import { observable, runInAction } from '@xmob/core';
import { expect, it } from 'vitest';
import type { MergeRequestDetailVM } from '../../merge-request-detail';
import { FollowUpActions } from './actions';

function setup() {
  const controller = new AbortController();
  const connection = observable({
    id: 'work',
    provider: 'gitlab',
    credentialsRevision: 1,
    gitlabUrl: 'https://forge.test/root',
  });
  const project = observable({ id: 54, path_with_namespace: 'team/a' });
  const request = observable({
    id: 100,
    iid: 15,
    project_id: 54,
    title: 'Billing review',
  });
  const draftReview = observable({ saving: false });
  const thread = observable({
    id: '14'.repeat(20),
    individual_note: false,
    notes: [
      {
        id: 321,
        body: 'Cover refunds',
        internal: false,
        resolvable: true,
        resolved: false,
      },
    ],
  });
  const detail = {
    unmountSignal: controller.signal,
    activityDiscussions: [thread],
    merge: { isMerging: false },
    parentViewModel: {
      mrInfo: {
        mergeContext: { connection, project, mergeRequestIid: 15 },
        mergeRequestDetail: request,
        mergeRequestDiscussionsQuery: {},
        draftReview,
      },
    },
  };
  const model = new FollowUpActions(detail as unknown as MergeRequestDetailVM);
  const menu = () => model.menu(thread.id, 321);
  return {
    model,
    menu,
    connection,
    project,
    request,
    thread,
    draftReview,
    controller,
  };
}

it.each([
  'account',
  'token',
  'url',
  'provider',
  'project',
  'path',
  'mr',
  'iid',
])('clears the target and retained result when %s changes', (kind) => {
  const { model, menu, connection, project, request, controller } = setup();
  const action = menu()!;
  expect(action.href).toBe(
    'https://forge.test/root/team/a/-/merge_requests/15#note_321',
  );
  action.followUp!();
  const original = model.selected!;
  expect(model.current(original)).toBe(true);
  runInAction(() => {
    model.receipts.set(original.key, { uncertain: true, title: 'Refunds' });
    if (kind === 'account') connection.id = 'other';
    if (kind === 'token') connection.credentialsRevision++;
    if (kind === 'url') connection.gitlabUrl = 'https://other.test';
    if (kind === 'provider') connection.provider = 'github';
    if (kind === 'project') project.id++;
    if (kind === 'path') project.path_with_namespace = 'team/b';
    if (kind === 'mr') request.id++;
    if (kind === 'iid') request.iid++;
  });
  expect(model.selected).toBeUndefined();
  expect(model.receipts.size).toBe(0);
  expect(model.current(original)).toBe(false);
  action.followUp!();
  expect(model.selected).toBeUndefined();
  controller.abort();
});

it.each(['root', 'edit', 'private', 'resolved'])(
  'invalidates an open preview when its %s changes',
  (kind) => {
    const { model, menu, thread, controller } = setup();
    menu()!.followUp!();
    const snapshot = model.selected!;
    runInAction(() => {
      const root = thread.notes[0];
      if (kind === 'root') root.id++;
      if (kind === 'edit') root.body = 'Changed';
      if (kind === 'private') root.internal = true;
      if (kind === 'resolved') root.resolved = true;
    });
    expect(model.current(snapshot)).toBe(false);
    if (kind !== 'edit') expect(menu()?.followUp).toBeUndefined();
    model.close();
    controller.abort();
  },
);

it('blocks new actions while publishing a review and requires both IDs', () => {
  const { model, menu, draftReview, thread, controller } = setup();
  expect(model.menu('', 321)).toBeUndefined();
  expect(model.menu('missing', 321)).toBeUndefined();
  expect(model.menu(thread.id, 322)).toBeUndefined();
  const action = menu()!;
  runInAction(() => {
    draftReview.saving = true;
  });
  expect(menu()?.disabled).toBe(true);
  action.followUp!();
  expect(model.selected).toBeUndefined();
  controller.abort();
});
