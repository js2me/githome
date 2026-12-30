import { afterEach, expect, it, vi } from 'vitest';
import { loadBadgeImage } from './image';

const source = 'https://images.example/status.svg';
const signal = new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());
it('requests a public image directly with no browser or GitLab credentials', async () => {
  const fetch = vi.fn(
    async () =>
      new Response('<svg/>', {
        headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
      }),
  );
  vi.stubGlobal('fetch', fetch);
  const image = await loadBadgeImage(source, signal);
  expect(fetch).toHaveBeenCalledWith(source, {
    credentials: 'omit',
    redirect: 'error',
    mode: 'cors',
    referrerPolicy: 'no-referrer',
    signal,
    method: 'GET',
    cache: 'no-store',
  });
  expect(image.type).toBe('image/svg+xml');
  expect(await image.text()).toBe('<svg/>');
});
it.each([
  'http://images.example/x',
  'https://example/%{project_path}',
  `${source}?token=value`,
  'javascript:alert(1)',
])('never fetches %s', async (value) => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await expect(loadBadgeImage(value, signal)).rejects.toMatchObject({
    key: 'badges.imageError',
  });
  expect(fetch).not.toHaveBeenCalled();
});
it.each([
  ['text/html', '<html/>', 0],
  ['image/svg+xml', '', 0],
  ['image/png', 'small', 1024 * 1024 + 1],
  ['image/gif', 'x'.repeat(1024 * 1024 + 1), 0],
] as const)(
  'rejects unsafe, oversized or empty %s responses',
  async (type, data, length) => {
    const headers = new Headers({ 'Content-Type': type });
    if (length) headers.set('content-length', String(length));
    const response = new Response(data, { headers });
    vi.stubGlobal('fetch', async () => response);
    await expect(loadBadgeImage(source, signal)).rejects.toMatchObject({
      key: 'badges.imageError',
    });
    expect(response.body?.locked).toBe(false);
  },
);
