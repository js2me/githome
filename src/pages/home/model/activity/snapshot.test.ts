import { afterEach, expect, it, vi } from 'vitest';
import { activityWindow, buildActivityCalendar } from './calendar';
import { readActivitySnapshot, saveActivitySnapshot } from './snapshot';

const connection = {
  id: 'work',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'not-persisted',
  credentialsRevision: 'original',
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('restores only same-day counts for the same account and credentials', () => {
  vi.useFakeTimers();
  const now = new Date(2026, 11, 3, 12);
  vi.setSystemTime(now);
  const storage = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    setItem: (key: string, value: string) => storage.set(key, value),
    getItem: (key: string) => storage.get(key),
  });
  const range = activityWindow(now);
  const events = [
    { id: 1, created_at: now.toISOString(), target_title: 'not-persisted' },
    { id: 2, created_at: new Date(2026, 11, 2, 12).toISOString() },
  ];

  saveActivitySnapshot(connection, buildActivityCalendar(range, events, true));
  expect(storage.size).toBe(0);
  saveActivitySnapshot(connection, buildActivityCalendar(range, events));
  const snapshot = readActivitySnapshot(connection);
  expect(snapshot).toMatchObject({ todayCount: 1, weekTotal: 2 });
  expect(snapshot?.days.every(({ entries }) => !entries.length)).toBe(true);
  expect([...storage.values()].join()).not.toContain('not-persisted');
  expect(readActivitySnapshot({ ...connection, id: 'other' })).toBeUndefined();
  expect(
    readActivitySnapshot({ ...connection, credentialsRevision: 'rotated' }),
  ).toBeUndefined();
  vi.setSystemTime(new Date(2026, 11, 4, 12));
  expect(readActivitySnapshot(connection)).toBeUndefined();
});
