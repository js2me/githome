import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileAction } from '../edit';
import { RemoteRepository } from '../repository';
import { lfsPointer, lfsTracked, snapshotPointer } from './lfs';
import { replaceLfs } from './lfs-update';

const oid = 'a'.repeat(64);
const pointer = (id = oid, size = 3) =>
  `version https://git-lfs.github.com/spec/v1\noid sha256:${id}\nsize ${size}\n`;
const attrs = '*.bin filter=lfs diff=lfs merge=lfs -text';
const snapshot = {
  commit_id: 'b'.repeat(40),
  last_commit_id: 'c'.repeat(40),
  content: btoa(pointer()),
};
const path = 'assets/logo.bin';
const connection = {
  id: 'a',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'fixture',
};
const api = new RemoteRepository(connection, 42, new AbortController().signal);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Git LFS', () => {
  it('recognizes v1 pointers without treating ordinary text or invalid base64 as a pointer', () => {
    expect(lfsPointer(pointer())).toEqual({ oid, size: 3 });
    expect(lfsPointer(pointer().replaceAll('\n', '\r\n'))).toEqual({
      oid,
      size: 3,
    });
    expect(lfsPointer(pointer(oid, 0))).toEqual({ oid, size: 0 });
    expect(snapshotPointer(snapshot)).toEqual({ oid, size: 3 });
    expect(snapshotPointer({ ...snapshot, content: '%' })).toBeUndefined();
    expect(lfsPointer(pointer('bad'))).toBeUndefined();
    expect(lfsPointer(`docs\n${pointer()}`)).toBeUndefined();
    expect(lfsPointer(`${pointer()}docs`)).toBeUndefined();
  });
  it.each(['edit', 'replace', 'move'] as const)(
    'blocks %s via the multi-file API while accepting regular files',
    (mode) => {
      expect(() =>
        fileAction(mode, path, 'new.bin', 'content', snapshot),
      ).toThrow();
      expect(
        fileAction(mode, path, 'new.bin', 'content', {
          ...snapshot,
          content: btoa('text'),
        }),
      ).toHaveProperty('last_commit_id', snapshot.last_commit_id);
    },
  );
  it('uses the root GitLab parser and Git directory rules together', () => {
    expect(lfsTracked(path, [attrs, ''])).toBe(true);
    expect(
      lfsTracked(path, [
        '# logo\n* text=auto\n/assets/logo.* filter=lfs',
        '*.png -filter',
      ]),
    ).toBe(true);
    expect(lfsTracked(path, ['', attrs])).toBe(false);
    expect(lfsTracked(path, [attrs, 'logo.bin -filter'])).toBe(false);
    expect(lfsTracked(path, [attrs, 'logo.bin !filter'])).toBe(false);
    expect(lfsTracked(path, [attrs, 'logo.bin filter=other'])).toBe(false);
    expect(lfsTracked(path, [`${attrs}\n* text=auto`, ''])).toBe(false);
    expect(lfsTracked(path, [`${attrs}\n*.bin filter=lfs`, ''])).toBe(false);
    expect(lfsTracked(path, [`${attrs}\n[attr]bin -filter`, ''])).toBe(false);
    expect(lfsTracked(path, [`${attrs}\n"logo.bin" -filter`, ''])).toBe(false);
    expect(lfsTracked(path, [`${attrs}\n**/logo.* -filter`, ''])).toBe(false);
  });
});

function fixture(branch = 'main') {
  const data = new FormData();
  data.set('message', 'Replace logo');
  data.set('branch', branch);
  data.set('upload', new File(['abc'], 'new.bin'));
  const state = {
    enabled: true,
    canPush: true,
    otherBranch: false,
    hash: snapshot.commit_id,
    latest: snapshot.last_commit_id,
    attrs,
    html: false,
    verified: true,
    status: 200,
    writes: [] as unknown[],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      if (init.method === 'PUT') {
        state.writes.push({ url, body: JSON.parse(String(init.body)) });
        return Response.json(
          { branch, file_path: path },
          { status: state.status },
        );
      }
      if (url.endsWith('/projects/42'))
        return Response.json({ id: 42, lfs_enabled: state.enabled });
      if (url.endsWith('/branches/main'))
        return Response.json({
          name: 'main',
          can_push: state.canPush,
          commit: { id: state.hash },
        });
      if (url.includes('/branches/'))
        return state.otherBranch
          ? Response.json({ name: branch })
          : new Response(null, { status: 404 });
      if (url.includes('.gitattributes/raw')) {
        expect(url).toContain(`?ref=${snapshot.commit_id}`);
        expect(init.cache).toBe('no-store');
        expect(init.redirect).toBe('error');
        if (url.includes('assets%2F'))
          return new Response(null, { status: 404 });
        return new Response(state.attrs, {
          headers: { 'content-type': state.html ? 'text/html' : 'text/plain' },
        });
      }
      if (url.includes('/files/assets%2Flogo.bin?')) {
        if (state.writes.length)
          return Response.json({
            ...snapshot,
            last_commit_id: 'd'.repeat(40),
            content: btoa(
              state.verified
                ? pointer(
                    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
                  )
                : 'abc',
            ),
          });
        return Response.json({ ...snapshot, last_commit_id: state.latest });
      }
      throw new Error(url);
    }),
  );
  return { state, save: () => replaceLfs(api, path, 'main', snapshot, data) };
}

describe('GitLab LFS uploads', () => {
  it.each(['main', 'new/branch'])(
    'uploads exactly one file and checks the resulting object on %s',
    async (branch) => {
      const { state, save } = fixture(branch);
      state.canPush = branch === 'main';
      expect(await save()).toEqual({ nextBranch: branch, nextPath: path });
      expect(state.writes).toEqual([
        {
          url: expect.stringContaining(
            '/projects/42/repository/files/assets%2Flogo.bin',
          ),
          body: {
            branch,
            ...(branch !== 'main' && { start_branch: 'main' }),
            commit_message: 'Replace logo',
            content: btoa('abc'),
            encoding: 'base64',
            last_commit_id: snapshot.last_commit_id,
          },
        },
      ]);
    },
  );
  it.each([
    'branch',
    'revision',
    'disabled',
    'attributes',
    'html',
    'readOnly',
    'exists',
  ])('stops before uploading on %s', async (issue) => {
    const { state, save } = fixture(issue === 'exists' ? 'other' : 'main');
    if (issue === 'branch') state.hash = 'e'.repeat(40);
    if (issue === 'revision') state.latest = 'e'.repeat(40);
    if (issue === 'disabled') state.enabled = false;
    if (issue === 'attributes') state.attrs = '*.foo filter=lfs';
    if (issue === 'html') state.html = true;
    if (issue === 'readOnly') state.canPush = false;
    if (issue === 'exists') state.otherBranch = true;
    await expect(save()).rejects.toThrow();
    expect(state.writes).toHaveLength(0);
  });
  it('does not report success for a regular blob after GitLab returns 200', async () => {
    const { state, save } = fixture();
    state.verified = false;
    expect(await save()).toBeUndefined();
    expect(state.writes).toHaveLength(1);
  });
  it('offers a local Git LFS fallback on unsupported servers', async () => {
    const { state, save } = fixture();
    state.status = 405;
    await expect(save()).rejects.toMatchObject({ key: 'files.lfsLocal' });
    expect(state.writes).toHaveLength(1);
  });
  it('requires local Git LFS for custom clean/smudge extensions', async () => {
    const { state } = fixture();
    const data = new FormData();
    data.set('branch', 'main');
    data.set('message', 'Replace');
    data.set('upload', new File(['abc'], 'logo.bin'));
    const extended = pointer().replace(
      'oid sha256:',
      `ext-0-custom sha256:${oid}\noid sha256:`,
    );
    await expect(
      replaceLfs(
        api,
        path,
        'main',
        { ...snapshot, content: btoa(extended) },
        data,
      ),
    ).rejects.toMatchObject({ key: 'files.lfsLocal' });
    expect(state.writes).toHaveLength(0);
  });
});
