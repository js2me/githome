import { afterEach, expect, it, vi } from 'vitest';
import { type Fields, manageResource, type Resource } from '../management';
import type { ManagementAccess } from '../management-access';

const connection = {
  id: 'lab',
  provider: 'gitlab',
  gitlabUrl: 'https://example.test',
  gitToken: 'fixture',
} as const;
const project: Resource = {
  kind: 'projects',
  id: 81,
  fullPath: 'team/tool',
  name: 'Tool',
  path: 'tool',
  description: '',
  visibility: 'private',
  pending: false,
  merge_method: 'merge',
  automatic_rebase_enabled: false,
  merge_pipelines_enabled: true,
  merge_trains_enabled: true,
  merge_trains_skip_train_allowed: false,
  max_pipelines_per_merge_train: null,
  merge_train_enforcement: 'allow_bypass',
  ci_allow_fork_pipelines_to_run_in_parent_project: false,
  protect_merge_request_pipelines: false,
  ci_skip_branch_pipelines_for_mrs: true,
  only_allow_merge_if_pipeline_succeeds: true,
  allow_merge_on_skipped_pipeline: false,
  ci_config_path: null,
  builds_access_level: 'enabled',
};
const save = (fields: Fields) =>
  manageResource(
    connection,
    project,
    'edit',
    fields,
    '',
    new AbortController().signal,
  );
function setup(
  patch: Partial<Resource>,
  grants: ManagementAccess = { edit: true },
) {
  const writes: Fields[] = [];
  const latest = {
    ...project,
    path_with_namespace: project.fullPath,
    ...patch,
  };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (url.endsWith('/api/graphql'))
      return Response.json({
        data: {
          subject: { id: 'gid://gitlab/Project/81', userPermissions: grants },
        },
      });
    if (init.method === 'PUT') {
      const body = JSON.parse(String(init.body));
      writes.push(body);
      return Response.json({ ...latest, ...body });
    }
    return Response.json(latest);
  });
  return writes;
}
afterEach(() => vi.unstubAllGlobals());

it.each([
  [{ merge_trains_enabled: false }, { merge_pipelines_enabled: false }],
  [{ merge_trains_skip_train_allowed: true }, { merge_method: 'ff' }],
  [
    { max_pipelines_per_merge_train: 3 },
    { merge_train_enforcement: 'enforce_for_all_users' },
  ],
  [
    { allow_merge_on_skipped_pipeline: true },
    { only_allow_merge_if_pipeline_succeeds: false },
  ],
  [
    { ci_skip_branch_pipelines_for_mrs: false },
    { ci_config_path: 'other.yml' },
  ],
  [
    { ci_allow_fork_pipelines_to_run_in_parent_project: true },
    { builds_access_level: 'disabled' },
  ],
  [
    { protect_merge_request_pipelines: true },
    { protect_merge_request_pipelines: undefined },
  ],
] as const)(
  'does not update %o when a setting it depends on changed',
  async (fields, patch) => {
    const writes = setup(patch);
    await expect(save(fields)).rejects.toMatchObject({
      key: 'management.editConflict',
    });
    expect(writes).toEqual([]);
  },
);

it.each([{}, { edit: false }])(
  'requires confirmed edit permission %o for sensitive CI operations',
  async (grants) => {
    const writes = setup({}, grants);
    await expect(
      save({ ci_allow_fork_pipelines_to_run_in_parent_project: true }),
    ).rejects.toMatchObject({ key: 'management.editAccessChanged' });
    expect(writes).toEqual([]);
  },
);

it('writes only the requested CI settings when unrelated metadata changed', async () => {
  const fields = {
    ci_allow_fork_pipelines_to_run_in_parent_project: true,
    protect_merge_request_pipelines: true,
    ci_skip_branch_pipelines_for_mrs: false,
  };
  const writes = setup({ description: 'Other edit' });
  await expect(save(fields)).resolves.toMatchObject(fields);
  expect(writes).toEqual([fields]);
});
