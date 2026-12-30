import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemoteRepository } from '../repository';
import { inspectBranch } from './details';
import { branchDivergence } from './divergence';

const api = new RemoteRepository(
  { id: 'test', gitlabUrl: 'https://gitlab.example', gitToken: 'fixture' },
  45,
  new AbortController().signal,
);
const from = 'a'.repeat(40);
const to = 'b'.repeat(40);
const extra = 'c'.repeat(40);
const name = 'release/2026.12';
const branch = {
  name,
  commit: { id: to },
  protected: true,
  default: false,
  can_push: false,
};
const project = { id: 45, default_branch: 'main' };
const mock = () => {
  const fn = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fn);
  return fn;
};
const noEndpoint = () => new Response('', { status: 404 });
afterEach(() => vi.unstubAllGlobals());
describe('Branch divergence', () => {
  it('uses the authenticated endpoint with SHA refs and no count cap', async () => {
    const fetch = mock().mockResolvedValue(
      Response.json({ ahead: 21, behind: 14 }),
    );
    expect(await branchDivergence(api, from, to)).toEqual({
      ahead: { count: 21, range: `${from}..${to}` },
      behind: { count: 14, range: `${to}..${from}` },
    });
    expect(String(fetch.mock.calls[0][0])).toContain(
      `/diverging_commits?from=${from}&to=${to}&max_count=0`,
    );
    expect(fetch.mock.calls[0][1]?.cache).toBe('no-store');
  });
  it('uses no network for equal commits and rejects mutable refs', async () => {
    const fetch = mock();
    const same = await branchDivergence(api, to, to);
    expect(same.ahead.count + same.behind.count).toBe(0);
    await expect(branchDivergence(api, 'main', to)).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('uses the two revision ranges only when the endpoint is absent', async () => {
    const fetch = mock()
      .mockResolvedValueOnce(noEndpoint())
      .mockResolvedValueOnce(Response.json([{ id: to }, { id: extra }]))
      .mockResolvedValueOnce(Response.json([]));
    const result = await branchDivergence(api, from, to);
    expect(result.ahead).toMatchObject({ count: 2, partial: false });
    expect(result.behind).toMatchObject({ count: 0, partial: false });
    expect(String(fetch.mock.calls[1][0])).toContain(
      `/commits?ref_name=${from}..${to}&order=topo`,
    );
    expect(String(fetch.mock.calls[2][0])).toContain(
      `/commits?ref_name=${to}..${from}&order=topo`,
    );
  });
  it('distinguishes missing headers and an explicit next page from exact counts', async () => {
    mock()
      .mockResolvedValueOnce(noEndpoint())
      .mockResolvedValueOnce(
        Response.json([{ id: to }], { headers: { 'X-Per-Page': '1' } }),
      )
      .mockResolvedValueOnce(
        Response.json([{ id: from }], { headers: { 'X-Next-Page': '2' } }),
      );
    const result = await branchDivergence(api, from, to);
    expect(result.ahead.partial && result.behind.partial).toBe(true);
  });
  it('does not bypass rate limits or permissions or trust impossible results', async () => {
    const fetch = mock();
    for (const response of [
      new Response('', { status: 403 }),
      new Response('', { status: 429 }),
      Response.json({ ahead: -1, behind: 1 }),
      Response.json({ ahead: 0, behind: 0 }),
      Response.json({ ahead: 1.5, behind: 1 }),
    ]) {
      fetch.mockResolvedValueOnce(response);
      await expect(branchDivergence(api, from, to)).rejects.toThrow();
    }
    expect(fetch).toHaveBeenCalledTimes(5);
  });
  it('rejects duplicate, incomplete, or overlapping ranges', async () => {
    const fetch = mock();
    for (const [ahead, behind] of [
      [[], []],
      [[to, to], []],
      [[extra], [from]],
      [[to, from], []],
      [
        [to, extra],
        [from, extra],
      ],
    ]) {
      fetch
        .mockResolvedValueOnce(noEndpoint())
        .mockResolvedValueOnce(Response.json(ahead.map((id) => ({ id }))))
        .mockResolvedValueOnce(Response.json(behind.map((id) => ({ id }))));
      await expect(branchDivergence(api, from, to)).rejects.toThrow();
    }
  });
});
describe('Branch inspection', () => {
  it('preserves direct and inherited rules, respecting case and the server push grant', async () => {
    const rule = { name, merge_access_levels: [], push_access_levels: [] };
    const wildcard = { ...rule, name: 'release/*', inherited: true };
    mock()
      .mockResolvedValueOnce(Response.json(project))
      .mockResolvedValueOnce(Response.json(branch))
      .mockResolvedValueOnce(
        Response.json({ ...branch, name: 'main', default: true }),
      )
      .mockResolvedValueOnce(
        Response.json([rule, wildcard, { ...rule, name: 'Release/*' }]),
      );
    const details = await inspectBranch(api, name);
    expect(details.rules).toEqual([rule, wildcard]);
    expect(details.branch.can_push).toBe(false);
    expect(details.divergence?.ahead.count).toBe(0);
  });
  it('preserves branch status when rules and default branch are restricted', async () => {
    mock()
      .mockResolvedValueOnce(Response.json(project))
      .mockResolvedValueOnce(Response.json(branch))
      .mockResolvedValue(new Response('', { status: 403 }));
    const details = await inspectBranch(api, name);
    expect(details.rules).toBeUndefined();
    expect(details.divergence).toBeUndefined();
    expect(details.branch.protected).toBe(true);
  });
  it('rejects mismatched project and branch identity', async () => {
    const fetch = mock();
    for (const [p, b] of [
      [{ ...project, id: 10 }, branch],
      [project, { ...branch, name: 'main' }],
      [project, { ...branch, default: true }],
    ]) {
      fetch
        .mockResolvedValueOnce(Response.json(p))
        .mockResolvedValueOnce(Response.json(b));
      await expect(inspectBranch(api, name)).rejects.toThrow();
    }
  });
});
