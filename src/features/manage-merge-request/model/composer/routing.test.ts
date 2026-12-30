import { afterEach, expect, it, vi } from 'vitest';
import { initialBranches } from './routing';
import { TargetDraft } from './target';

const scope = {
  connection: {
    id: 'git',
    provider: 'gitlab',
    gitlabUrl: 'https://example.test',
    gitToken: 'fixture',
  },
  projectId: 27,
  projectPath: 'team/portal',
} as const;
const response = () =>
  Response.json({
    data: {
      currentUser: { id: 'gid://gitlab/User/9' },
      project: {
        id: 'gid://gitlab/Project/27',
        fullPath: scope.projectPath,
        licensedFeatureAvailability: { available: true },
        targetBranchRules: {
          count: 1,
          nodes: [
            {
              id: 'gid://gitlab/Projects::TargetBranchRule/5',
              name: 'feature/*',
              targetBranch: 'develop',
            },
          ],
          pageInfo: { hasNextPage: false },
        },
      },
    },
  });
afterEach(() => vi.unstubAllGlobals());

it('keeps source and target parameters from list URLs and GitLab form links', () => {
  expect(
    initialBranches({ source_branch: 'feature/pay', target_branch: 'staging' }),
  ).toEqual({ source: 'feature/pay', target: 'staging' });
  expect(
    initialBranches({
      merge_request: { source_branch: 'hotfix', target_branch: ' release/v3 ' },
    }),
  ).toEqual({ source: 'hotfix', target: 'release/v3' });
  expect(initialBranches({ source_branch: [], target_branch: ' ' })).toEqual({
    source: undefined,
    target: undefined,
  });
  const draft = new TargetDraft(undefined, 'from-url');
  expect(draft.branch).toBe('from-url');
});
it('isolates fork drafts and does not overwrite user input with late routing rules', async () => {
  const wait = Promise.withResolvers<Response>();
  const fetch = vi.fn().mockImplementation(() => wait.promise);
  vi.stubGlobal('fetch', fetch);
  const local = new TargetDraft();
  const upstream = new TargetDraft();
  const signal = new AbortController().signal;
  const first = local.routing.load(scope, signal);
  const second = local.routing.load(scope, signal);
  expect(local.routing.pending).toBe(true);
  local.chooseBranch('manual');
  upstream.chooseBranch('stable');
  wait.resolve(response());
  await Promise.all([first, second]);
  expect(local.routing.pending).toBe(false);
  expect(local.routing.match('feature/login')?.targetBranch).toBe('develop');
  expect(local.routing.match('other')).toBeUndefined();
  expect(local.branch).toBe('manual');
  expect(upstream.routing.match('feature/login')).toBeUndefined();
  expect(upstream.branch).toBe('stable');
  expect(fetch).toHaveBeenCalledOnce();
});
it('drops rule responses received after the draft unmounted', async () => {
  const controller = new AbortController();
  vi.stubGlobal('fetch', async () => response());
  const draft = new TargetDraft();
  const loading = draft.routing.load(scope, controller.signal);
  controller.abort();
  await loading;
  expect(draft.routing.match('feature/login')).toBeUndefined();
  expect(draft.routing.failed).toBe(false);
});
it('retains manual selection on CE and ignores missing licensed GraphQL fields', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json({
      errors: [{ message: 'unknown', extensions: { code: 'undefinedField' } }],
    }),
  );
  const draft = new TargetDraft();
  await draft.routing.load(scope, new AbortController().signal);
  expect(draft.routing.failed).toBe(false);
  expect(draft.routing.pending).toBe(false);
  draft.chooseBranch('release');
  expect(draft.branch).toBe('release');
});
