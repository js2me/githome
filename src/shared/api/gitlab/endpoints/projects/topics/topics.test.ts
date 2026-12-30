import { afterEach, expect, it, vi } from 'vitest';
import {
  knownTopics,
  sameTopics,
  topicFilter,
  topicNames,
  verifyTopics,
} from './names';
import { findTopics } from './read';

const connection = {
  id: 'acct',
  gitlabUrl: 'https://git.example',
  gitToken: 'fixture',
  provider: 'gitlab',
} as const;
const signal = new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());
it('combines committed topic chips, pasted text and draft, ignoring case and empty entries', () => {
  expect(
    topicNames('Python,git', ',  git, ,python,', 'C++', ' Репозиторий '),
  ).toEqual(['Python', 'git', 'C++', 'Репозиторий']);
  expect(sameTopics(['Git', 'Python'], ['python', 'git'])).toBe(true);
  expect(sameTopics(['Git', 'Python'], ['python', 'other'])).toBe(false);
  expect(sameTopics([], undefined)).toBe(false);
  expect(topicFilter(' Git,  python, Git')).toEqual(['Git', 'python']);
});
it.each([[''], [null], [' git '], ['a,b'], ['foo\nbar']])(
  'rejects invalid names %o',
  (value) => {
    expect(knownTopics([value])).toBe(false);
    expect(() => verifyTopics([value])).toThrow();
  },
);
it('limits additions separately from topics already present', () => {
  const values = Array.from({ length: 51 }, (_, i) => String(i));
  expect(() => verifyTopics(values, ['0'])).not.toThrow();
  expect(() => verifyTopics(values)).toThrow();
  expect(topicFilter(values.join(','))).toEqual([]);
  expect(() => verifyTopics(['Java', 'java'])).toThrow();
});
it('fetches topic names without copying remote links and descriptions', async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json(
      [
        {
          id: 1,
          name: 'c++',
          title: 'C plus plus',
          avatar_url: 'https://avatar.example',
          description: 'hidden',
          total_projects_count: 7,
        },
        { id: 2, name: 'other', title: 'other' },
        { id: 3, name: 'c++', title: 'C plus plus', total_projects_count: 7 },
        { id: 0, name: 'bogus' },
        { id: 6, name: 'bad,name' },
      ],
      { headers: { 'X-Next-Page': '3' } },
    ),
  );
  vi.stubGlobal('fetch', fetch);
  const result = await findTopics(connection, 'c++', 2, signal);
  expect(result).toEqual({
    items: [
      { name: 'c++', title: 'C plus plus', projects: 7 },
      { name: 'other' },
    ],
    hasMore: true,
  });
  const [url, options] = fetch.mock.calls[0];
  const request = new URL(url, 'https://git.example');
  expect(request.pathname).toMatch(/\/api\/v4\/topics$/);
  expect(request.searchParams.get('search')).toBe('c++');
  expect(request.searchParams.get('page')).toBe('2');
  expect(options).toMatchObject({ cache: 'no-store', redirect: 'error' });
});
it('does not query invalid pages, providers or cancelled sessions', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await expect(findTopics(connection, '', 0, signal)).rejects.toThrow();
  await expect(
    // @ts-expect-error Untrusted connection imported from local storage.
    findTopics({ ...connection, provider: 'github' }, '', 1, signal),
  ).rejects.toThrow();
  await expect(
    findTopics(connection, '', 1, AbortSignal.abort('cancel')),
  ).rejects.toBe('cancel');
  expect(fetch).not.toHaveBeenCalled();
});
