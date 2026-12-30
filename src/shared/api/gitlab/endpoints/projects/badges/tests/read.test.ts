import { afterEach, expect, it, vi } from 'vitest';
import { badgeSummary, readBadges, renderBadge } from '../read';
import { address, placeholders, preview, fields as validate } from '../urls';
import { fields, fixture, group, project, row, signal } from './fixture';

afterEach(() => vi.unstubAllGlobals());
it('reads each page, marks group badges read only on projects and scopes permissions', async () => {
  const { reads, fetch } = fixture();
  const report = await readBadges(project, signal);
  expect(report.items).toMatchObject([
    { id: 11, own: true, fields },
    { id: 21, own: false, name: '' },
  ]);
  expect(report.access).toMatchObject({
    create: true,
    manage: true,
    parent: { id: 3, promote: false },
  });
  expect(reads).toHaveLength(2);
  expect(
    fetch.mock.calls.slice(1).every(([, init]) => init?.cache === 'no-store'),
  ).toBe(true);
  expect((await readBadges(group, signal)).items).toMatchObject([
    { id: 21, own: true },
  ]);
});
it.each([0, 10, 15, 20, 30, 40, 50, 99])(
  'checks role %i and an explicit grant for each scope',
  async (level) => {
    const { state } = fixture();
    state.level = level;
    expect((await readBadges(project, signal)).access.manage).toBe(
      [40, 50].includes(level),
    );
    expect((await readBadges(group, signal)).access.manage).toBe(level === 50);
    state.edit = false;
    expect((await readBadges(project, signal)).access.create).toBe(false);
    expect((await readBadges(group, signal)).access.create).toBe(false);
  },
);
it.each([
  { pending: true },
  { archived: true },
  { read: false },
  { actor: '' },
])('rejects unavailable resources %o', async (patch) => {
  const { state, reads } = fixture();
  Object.assign(state, patch);
  await expect(readBadges(project, signal)).rejects.toMatchObject({
    key: 'badges.denied',
  });
  expect(reads).toHaveLength(0);
});
it.each([{ id: 0 }, { id: 21 }, { kind: 'unknown' }, { project_id: 12 }])(
  'rejects duplicate or inconsistent identities %o',
  async (patch) => {
    const { state } = fixture();
    Object.assign(state.project[0], patch);
    await expect(readBadges(project, signal)).rejects.toMatchObject({
      key: 'badges.changed',
    });
  },
);
it('keeps unsafe legacy addresses out of the report and the overview cache', async () => {
  const { state, reads } = fixture();
  state.group[0].image_url = 'https://host/?private_token=secret';
  const report = await readBadges(project, signal);
  expect(report.items[1]).toEqual({ id: 21, own: false, name: '' });
  expect(JSON.stringify(report)).not.toContain('secret');
  expect(await badgeSummary(project, signal)).toEqual([
    { id: 11, name: fields.name },
    { id: 21, name: '' },
  ]);
  expect(reads.at(-1)?.searchParams.get('per_page')).toBe('4');
});
it('encodes templates only for the authenticated render request, with no fetch to an external URL', async () => {
  const { reads, fetch } = fixture();
  const report = await readBadges(project, signal);
  const result = await renderBadge(project, report, fields, signal, () => true);
  expect(result).toEqual({
    image: 'https://images.example/7.svg',
    link: 'https://git.example/team/app',
  });
  expect(reads.at(-1)?.pathname).toMatch(/\/projects\/7\/badges\/render$/);
  expect(reads.at(-1)?.searchParams.get('image_url')).toBe(fields.image);
  expect(
    fetch.mock.calls.every(([url]) => !url.includes('images.example/')),
  ).toBe(true);
});
it('does not send a draft after an account switch, role change or cancellation', async () => {
  const { state, reads } = fixture();
  const report = await readBadges(project, signal);
  const render = (current = true, s = signal) =>
    renderBadge(project, report, fields, s, () => current);
  await expect(render(false)).rejects.toMatchObject({ key: 'badges.denied' });
  state.level = 10;
  await expect(render()).rejects.toMatchObject({ key: 'badges.changed' });
  await expect(render(true, AbortSignal.abort('closed'))).rejects.toBe(
    'closed',
  );
  expect(reads.some((url) => url.pathname.endsWith('/render'))).toBe(false);
});
it.each([
  'file:///etc',
  'javascript:alert(1)',
  '//git.example',
  'data:image/png,abc',
  'https:/git.example',
  'https://user:pass@git.example',
  'https://git.example@other.example',
  'https://%{gitlab_server}/x',
  'https://git.example/%{unknown}',
  'https://git.example/?private_token=hidden',
  'https://git.example/?api-key=hidden',
  'https://git.example/?X-Amz-Signature=hidden',
  'https://git.example/#access_token=hidden',
  'https://git.example/?key=hidden',
  'https://git.example/?x=glpat-hidden',
  'https://git.example\\other',
  'https://git.example/\n',
])('rejects unsafe badge addresses %s', (value) => {
  expect(address(value)).toBeUndefined();
  expect(() => validate({ ...fields, image: value })).toThrow();
});
it('accepts documented placeholders and customization options, rejects a replaced host or unresolved variables', () => {
  for (const key of placeholders) {
    const template = `https://git.example/%{${key}}?key_color=red&key_text=ok`;
    expect(address(template)).toBeDefined();
    expect(address(template, false)).toBeUndefined();
  }
  const data = row(11, 'project');
  expect(() =>
    preview(fields, { ...data, rendered_image_url: 'https://other.example/x' }),
  ).toThrow();
  expect(
    preview(fields, {
      ...data,
      rendered_image_url: fields.image,
      rendered_link_url: fields.link,
    }),
  ).toBeUndefined();
});
