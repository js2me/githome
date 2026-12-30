import { expect, it, vi } from 'vitest';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { groupMergeRequestTarget } from './group-merge-requests';
import { openGitLabLink } from './open-gitlab-link';

const base = 'https://gitlab.test';
const link =
  base +
  '/lab/groups/apps/mobile/-/merge_requests?state=merged&assignee_username[]=one&assignee_username[]=two&source_project_id=43&non_archived=false&scope=assigned_to_me&iids[]=5&private_token=never-copy-me';

function fixture() {
  const open = vi.fn();
  const rememberReviewPosition = vi.fn();
  const workspace = {
    stores: {
      settings: {
        activeId: 'active',
        connections: [
          { id: 'host', gitlabUrl: base },
          { id: 'old', gitlabUrl: `${base}/lab` },
          { id: 'active', gitlabUrl: `${base}/lab` },
        ],
      },
    },
    routes: { group: { open } },
    navigation: { mergeRequests: { rememberReviewPosition } },
  } as unknown as Workspace;
  return { workspace, open, rememberReviewPosition };
}

it('opens a group MR link on the correct instance and account, with no project or credential parameters', async () => {
  const { workspace, open, rememberReviewPosition } = fixture();
  const before = vi.fn();
  await openGitLabLink(workspace, link, new AbortController().signal, before);
  expect(before).toHaveBeenCalledOnce();
  expect(rememberReviewPosition).toHaveBeenCalledOnce();
  expect(open).toHaveBeenCalledWith(
    { groupPath: 'apps/mobile' },
    {
      mergeQuery: false,
      query: {
        account: 'active',
        tab: 'merge-requests',
        state: 'merged',
        scope: 'assigned_to_me',
        source_project_id: '43',
        non_archived: 'false',
        author: null,
        q: null,
        assignee: 'one,two',
      },
    },
  );
});
it('accepts root groups, rejects ambiguous links and does not intercept a project subgroup named groups', () => {
  const { workspace } = fixture();
  expect(
    groupMergeRequestTarget(
      workspace,
      `${base}/groups/platform/-/merge_requests/`,
    )?.groupPath,
  ).toBe('platform');
  for (const href of [
    `${base}/groups/a/-/merge_requests/2`,
    `${base}/groups/a/-/merge_requests/2/diffs`,
    `${base}/lab/app/groups/subproject/-/merge_requests`,
    `${base}/groups/a/%00/-/merge_requests`,
    'https://private:secret@gitlab.test/groups/platform/-/merge_requests',
  ])
    expect(groupMergeRequestTarget(workspace, href)).toBeUndefined();
  expect(() =>
    groupMergeRequestTarget(
      workspace,
      'https://other.test/groups/a/-/merge_requests',
    ),
  ).toThrow();
});
it('does not navigate after cancellation', async () => {
  const { workspace, open, rememberReviewPosition } = fixture();
  await openGitLabLink(workspace, link, AbortSignal.abort());
  expect(open).not.toHaveBeenCalled();
  expect(rememberReviewPosition).not.toHaveBeenCalled();
});
