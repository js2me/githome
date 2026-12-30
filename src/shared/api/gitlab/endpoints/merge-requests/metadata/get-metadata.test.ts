import { afterEach, expect, it, vi } from 'vitest';
import { getMergeRequestMetadata } from './get-metadata';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'test',
};
const load = () =>
  getMergeRequestMetadata(
    connection,
    'team/demo',
    1,
    new AbortController().signal,
  );

afterEach(() => vi.unstubAllGlobals());
it('retains explicit permissions from both project and merge request', async () => {
  const request = vi.fn().mockResolvedValue(
    Response.json({
      data: {
        project: {
          userPermissions: {
            adminAllResources: true,
            createPipeline: true,
            pushCode: false,
            uploadFile: false,
          },
          mergeRequest: {
            userPermissions: {
              adminMergeRequest: false,
              updateMergeRequest: true,
              pushToSourceBranch: false,
              revertOnCurrentMergeRequest: false,
              cherryPickOnCurrentMergeRequest: true,
            },
          },
        },
      },
    }),
  );
  vi.stubGlobal('fetch', request);
  expect(await load()).toMatchObject({
    canUpdate: true,
    canManage: false,
    canPushSource: false,
    canPushCode: false,
    canUploadFile: false,
    canRevert: false,
    canCherryPick: true,
    canCreatePipeline: true,
    isAdministrator: true,
  });
  expect(request).toHaveBeenCalledTimes(1);
});

it('keeps labels and update permission on older GitLab schemas', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        errors: [
          {
            message: 'Unknown field adminAllResources',
            extensions: {
              code: 'undefinedField',
              fieldName: 'adminAllResources',
            },
          },
        ],
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        data: {
          project: {
            mergeRequest: {
              userPermissions: { updateMergeRequest: false },
              labels: { nodes: [{ title: 'bug' }] },
            },
          },
        },
      }),
    );
  vi.stubGlobal('fetch', request);
  expect(await load()).toMatchObject({
    canUpdate: false,
    canManage: undefined,
    labels: [{ title: 'bug' }],
  });
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[0][1].body).toContain('adminAllResources');
  expect(request.mock.calls[1][1].body).not.toContain('adminAllResources');
});
