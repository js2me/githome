import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Schedule, SchedulesApi } from './api';

const connection = {
  id: 'demo',
  provider: 'gitlab',
  gitToken: 'test',
  gitlabUrl: 'https://gitlab.example',
} as const;
const original: Schedule = {
  id: 42,
  ref: 'refs/heads/test',
  active: true,
  description: 'Test',
  cron: '0 0 * * *',
  cron_timezone: 'UTC',
  updated_at: '2026-07-01T00:00:00Z',
  owner: { id: 8, username: 'owner' },
  inputs: [{ name: 'target', value: 'test' }],
};
const controller = new AbortController();
const api = new SchedulesApi(connection, 12, controller.signal);
const allowed = () => true;
function mock(item: unknown) {
  const fetch = vi.fn().mockImplementation(async () => Response.json(item));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

describe('schedule changes', () => {
  it.each([
    { id: 11 },
    { ref: 'refs/heads/prod' },
    { owner: { id: 19, username: 'owner' } },
    { active: false },
    { updated_at: '2026-07-02T00:00:00Z' },
    { inputs: [{ name: 'target', value: 'production' }] },
  ])('never plays a changed schedule: %o', async (patch) => {
    const fetch = mock({ ...original, ...patch });
    await expect(
      api.change({ kind: 'play', id: 42 }, original, allowed),
    ).rejects.toMatchObject({ key: 'schedule.changed' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].cache).toBe('no-store');
  });

  it.each(['delete', 'take_ownership'] as const)(
    'checks access twice for %s',
    async (kind) => {
      const fetch = mock(original);
      const check = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
      await expect(
        api.change({ kind, id: 42 }, original, check),
      ).rejects.toMatchObject({ key: 'schedule.forbidden' });
      expect(fetch).toHaveBeenCalledTimes(1);
    },
  );

  it('does not create or delete when access is denied', async () => {
    const fetch = mock(original);
    await expect(
      api.change({ kind: 'save', fields: original }, undefined, () => false),
    ).rejects.toThrow();
    await expect(
      api.change({ kind: 'delete', id: 42 }, original, () => false),
    ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refuses to delete a schedule that disappeared after confirmation', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetch);
    await expect(
      api.change({ kind: 'delete', id: 42 }, original, allowed),
    ).rejects.toMatchObject({ key: 'schedule.changed' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('sends only the edited fields, preserving ref, activation, inputs and variables', async () => {
    const fetch = mock({
      ...original,
      variables: [{ key: 'OPTION', value: 'abc' }],
    });
    await api.change(
      { kind: 'save', id: 42, fields: { ...original, description: 'Changed' } },
      original,
      allowed,
    );
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][1]).toMatchObject({
      method: 'PUT',
      body: '{"description":"Changed"}',
    });
  });
});
