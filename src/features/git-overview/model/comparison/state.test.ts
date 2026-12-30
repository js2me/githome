import { expect, it, vi } from 'vitest';
import type {
  LocalCompareApi,
  LocalCompareFile,
  LocalCompareRequest,
  LocalCompareResult,
} from '@/shared/lib/local-copies/compare';
import type {
  LocalFileResult,
  LocalResult,
} from '@/shared/lib/local-copies/types';
import { BranchComparison } from './state';

const entry = {
  id: 'one',
  path: '/workspace/project',
  connectionId: 'work',
  projectId: 33,
};
const branch = {
  name: 'topic/test',
  sha: 'b'.repeat(40),
  merged: false,
  latest: 'test',
};
const head = 'a'.repeat(40);
const upstream = { kind: 'upstream' as const, sha: 'c'.repeat(40) };
const checkout = {
  entry,
  branch: 'main',
  head,
  tracking: { remote: 'origin', branch: 'main' },
  remotes: [],
};
const row = {
  entry,
  snapshot: {
    checkout,
    latest: '',
    dirty: true,
    branches: [branch],
    upstream: { ahead: 0, behind: 35, sha: upstream.sha, incoming: [] },
  },
};
const files: LocalCompareFile[] = [
  {
    path: 'renamed.txt',
    oldPath: 'first.txt',
    status: 'renamed',
    a_mode: '100644',
    b_mode: '100644',
  },
  { path: 'added.txt', status: 'added', a_mode: '000000', b_mode: '100755' },
];
const sha = 'd'.repeat(40);
const result = (req: LocalCompareRequest): LocalCompareResult => {
  const to = req.reverse ? head : req.target.sha;
  return {
    from: req.reverse ? req.target.sha : head,
    to,
    base: head,
    head: req.commit || to,
    total: 35,
    commits: [{ sha, subject: 'change', author: 'a', date: '2026-12-30' }],
    files,
  };
};
function setup() {
  const compare = vi.fn<LocalCompareApi['compare']>(async (_id, req) => ({
    ok: true,
    value: result(req),
  }));
  const compareFile = vi.fn<LocalCompareApi['compareFile']>(
    async (_id, _req, file) => ({
      ok: true,
      value: { kind: 'text', text: file.path },
    }),
  );
  return {
    compare,
    compareFile,
    state: new BranchComparison({ compare, compareFile }),
  };
}
it('compares committed objects on a dirty checkout and reads just the selected file', async () => {
  const { state, compare, compareFile } = setup();
  await state.open(row, upstream);
  expect(compare).toHaveBeenCalledExactlyOnceWith('one', {
    expected: checkout,
    target: upstream,
    page: 1,
    straight: false,
    reverse: false,
  });
  expect(state.labels.map((item) => item.name)).toEqual([
    'main',
    'origin/main',
  ]);
  expect(state.patch).toMatchObject({
    renamed_file: true,
    old_path: 'first.txt',
    diff: 'renamed.txt',
  });
  expect(compareFile).toHaveBeenCalledTimes(1);
  state.search = ' FIRST ';
  expect(state.files).toEqual([files[0]]);
  await state.select(files[1]);
  expect(state.patch).toMatchObject({
    new_file: true,
    diff: 'added.txt',
    b_mode: '100755',
  });
  await state.select({ ...files[1], path: 'unlisted.txt' });
  expect(compareFile).toHaveBeenCalledTimes(2);
});
it('never reads other entries, missing local heads or an unknown target', async () => {
  const { state, compare } = setup();
  expect(new BranchComparison({ compare }).supported).toBe(false);
  state.open({ ...row, entry: { ...entry, path: '/other' } }, upstream);
  state.open(row, { ...upstream, sha: 'other' });
  state.open(row, { ...branch, kind: 'branch', name: 'not-in-list' });
  state.open(
    {
      ...row,
      snapshot: { ...row.snapshot, checkout: { ...checkout, head: null } },
    },
    upstream,
  );
  expect(compare).not.toHaveBeenCalled();
  expect(state.request).toBeNull();
});
it('initially points to outgoing commits when there are no incoming ones', async () => {
  const { state } = setup();
  await state.open(
    {
      ...row,
      snapshot: {
        ...row.snapshot,
        upstream: { ...row.snapshot.upstream, ahead: 1, behind: 0 },
      },
    },
    upstream,
  );
  expect(state.result?.to).toBe(head);
  expect(state.labels[0].name).toBe('origin/main');
});
it('changes direction and pages without fetching invisible patches or losing the commit range', async () => {
  const { state, compare, compareFile } = setup();
  await state.open(row, { ...branch, kind: 'branch' });
  await state.show('commits');
  await state.setPage(0);
  await state.setPage(3);
  await state.showCommit('not-on-page');
  expect(compare).toHaveBeenCalledTimes(1);
  await state.setPage(2);
  expect(state.request?.page).toBe(2);
  expect(compareFile).toHaveBeenCalledTimes(1);
  await state.showCommit(sha);
  expect(state.section).toBe('files');
  expect(state.result?.head).toBe(sha);
  expect(state.commit?.subject).toBe('change');
  await state.showCommit();
  expect(state.result?.head).toBe(branch.sha);
  expect(state.request?.page).toBe(2);
  await state.direct(true);
  await state.reverse();
  expect(state.request).toMatchObject({
    page: 1,
    reverse: true,
    straight: true,
  });
  expect(state.labels.map((r) => r.name)).toEqual([branch.name, 'main']);
});
it('drops deferred responses after reversing, changing files, or closing the dialog', async () => {
  const { state, compare, compareFile } = setup();
  const list = Promise.withResolvers<LocalResult<LocalCompareResult>>();
  compare.mockImplementationOnce(() => list.promise);
  const previous = state.open(row, upstream);
  await state.reverse();
  list.resolve({ ok: false, error: 'gitFailed' });
  await previous;
  expect(state.error).toBe('');
  expect(state.result?.to).toBe(head);
  const delayed = Promise.withResolvers<LocalResult<LocalFileResult>>();
  compareFile.mockImplementationOnce(() => delayed.promise);
  const older = state.select(files[0]);
  await state.select(files[1]);
  delayed.resolve({ ok: false, error: 'tooLarge' });
  await older;
  expect(state.fileError).toBe('');
  expect(state.patch?.new_path).toBe('added.txt');
  const loading = state.retry();
  state.close();
  await loading;
  expect([state.request, state.result, state.file, state.patch]).toEqual([
    null,
    null,
    null,
    null,
  ]);
});
it('rejects mismatched refs and allows retrying a single failed patch', async () => {
  const { state, compare, compareFile } = setup();
  compare.mockImplementationOnce(async (_id, req) => ({
    ok: true,
    value: { ...result(req), to: 'stale' },
  }));
  await state.open(row, upstream);
  expect(state.error).toBeTruthy();
  expect(state.result).toBeNull();
  expect(compareFile).not.toHaveBeenCalled();
  compareFile.mockResolvedValueOnce({ ok: false, error: 'checkoutChanged' });
  await state.retry();
  expect(state.fileError).toBeTruthy();
  expect(state.patch).toBeNull();
  compareFile.mockResolvedValueOnce({ ok: true, value: { kind: 'binary' } });
  await state.select(state.file!);
  expect(state.patch).toMatchObject({ diff: '', localPreview: 'binary' });
  expect(state.fileError).toBe('');
  expect(compare).toHaveBeenCalledTimes(2);
});
