import { afterEach, expect, it, vi } from 'vitest';
import type { EmailChange, EmailScope } from '../contracts';
import { readEmailSettings } from '../read';
import { saveEmailSettings } from '../write';
import { fixture, group, project, signal } from './fixture';

afterEach(() => vi.unstubAllGlobals());
const watch = { level: 'watch' } as const;

it.each([project, group])(
  'round trips $kind without overwriting defaults, hidden events or addresses',
  async (scope) => {
    const { state, writes } = fixture(scope);
    const original = await readEmailSettings(scope, signal);
    const custom = await saveEmailSettings(
      scope,
      original,
      { level: 'custom' },
      signal,
    );
    expect(custom.preferences.events.new_note).toBeNull();
    const events = { new_note: false, new_issue: false, failed_pipeline: true };
    const updated = await saveEmailSettings(scope, custom, { events }, signal);
    expect(updated.preferences.events).toEqual({
      ...custom.preferences.events,
      ...events,
    });
    expect(state.events).toMatchObject({
      notification_email: 'hidden@example.test',
      extra: 'secret-value',
      fixed_pipeline: null,
    });
    const restored = await saveEmailSettings(
      scope,
      updated,
      { level: 'global' },
      signal,
    );
    expect(restored.preferences.level).toBe('global');
    const next = await saveEmailSettings(
      scope,
      restored,
      { level: 'custom' },
      signal,
    );
    expect(next.preferences.events).toEqual(updated.preferences.events);
    expect(writes).toEqual(
      [
        { level: 'custom' },
        events,
        { level: 'global' },
        { level: 'custom' },
      ].map((body) => ({
        path: `/${scope.kind}/${scope.id}/notification_settings`,
        method: 'PUT',
        redirect: 'error',
        body,
      })),
    );
  },
);
it.each([
  {},
  { level: 'global' },
  { level: 'administrator' },
  { level: 'custom', events: { new_note: true } },
  { events: {} },
  { events: { new_note: true } },
  { notification_email: 'hidden@example.test' },
  { level: 'watch', notification_email: 'hidden@example.test' },
])(
  'never writes unknown fields or events before the server reveals Custom settings %o',
  async (change) => {
    const { writes } = fixture();
    const report = await readEmailSettings(project, signal);
    await expect(
      saveEmailSettings(project, report, change as EmailChange, signal),
    ).rejects.toThrow();
    expect(writes).toEqual([]);
  },
);
it.each([
  { unsupported: true },
  { new_epic: true },
  { new_note: null },
  { new_note: 1 },
  { new_note: 'true' },
  { notification_email: true },
  { level: true },
  { new_issue: true },
  { failed_pipeline: false },
  { new_merge_request: true },
  { extra: true },
  { new_note: true, secret: false },
])(
  'rejects unrecognized, hidden and ineffective event patches %o',
  async (events) => {
    const { state, writes } = fixture();
    state.level = 'custom';
    const report = await readEmailSettings(project, signal);
    await expect(
      saveEmailSettings(project, report, { events } as EmailChange, signal),
    ).rejects.toThrow();
    expect(writes).toEqual([]);
  },
);
it.each([
  'actor',
  'path',
  'credential',
  'stale',
  'level',
  'event',
  'missing',
  'unsupported',
  'abort',
  'mutated',
  'current',
])('checks %s again before writing', async (kind) => {
  const scope = { ...project, connection: { ...project.connection } };
  const controller = new AbortController();
  const { state, writes } = fixture(scope);
  state.level = 'custom';
  const report = await readEmailSettings(scope, signal);
  const change: EmailChange = { events: { new_note: true } };
  let current = true;
  if (kind === 'actor') state.actor = 'gid://gitlab/User/44';
  if (kind === 'path') state.fullPath = 'org/renamed';
  if (kind === 'stale') state.id = 44;
  if (kind === 'level') state.level = 'participating';
  if (kind === 'event') state.events.new_issue = false;
  if (kind === 'missing') delete state.events.new_note;
  if (kind === 'unsupported') state.events.new_note = 'unsupported';
  state.before = () => {
    if (kind === 'credential') scope.connection.gitToken = 'rotated';
    if (kind === 'abort') controller.abort();
    if (kind === 'mutated' && 'events' in change)
      change.events.new_note = false;
    if (kind === 'current') current = false;
  };
  await expect(
    saveEmailSettings(scope, report, change, controller.signal, () => current),
  ).rejects.toThrow();
  expect(writes).toEqual([]);
});
it.each(['echo', 'lost', 'actor', 'event', 'collateral', 'hidden', 'network'])(
  'keeps the result unconfirmed on %s mismatch or error',
  async (kind) => {
    const { state, writes } = fixture();
    state.level = 'custom';
    const report = await readEmailSettings(project, signal);
    if (kind === 'echo') state.ignore = true;
    if (kind === 'network') state.throwWrite = true;
    state.after = () => {
      if (kind === 'lost') state.readStatus = 403;
      if (kind === 'actor') state.actor = 'gid://gitlab/User/78';
      if (kind === 'event') state.events.new_note = false;
      if (kind === 'collateral') state.events.new_issue = false;
      if (kind === 'hidden') delete state.events.fixed_pipeline;
    };
    await expect(
      saveEmailSettings(
        project,
        report,
        { events: { new_note: true } },
        signal,
      ),
    ).rejects.toMatchObject({ key: 'gitlabEmail.uncertain' });
    expect(writes).toHaveLength(1);
  },
);
it.each([
  [400, 'rejected'],
  [403, 'denied'],
  [409, 'changed'],
  [422, 'rejected'],
  [429, 'limited'],
  [502, 'uncertain'],
  [201, 'uncertain'],
] as const)('redacts response details for HTTP %s', async (status, key) => {
  const { state, writes } = fixture();
  const report = await readEmailSettings(project, signal);
  state.writeStatus = status;
  const result = saveEmailSettings(project, report, watch, signal);
  await expect(result).rejects.toMatchObject({ key: `gitlabEmail.${key}` });
  await expect(result).rejects.not.toThrow(/hidden@example|fixture-token/);
  expect(writes).toHaveLength(1);
});
it('blocks writes to other accounts, hosts and resources before making requests', async () => {
  const { fetch } = fixture();
  const report = await readEmailSettings(project, signal);
  const cases: EmailScope[] = [
    group,
    { ...project, id: 33 },
    { ...project, id: 0 },
    { ...project, fullPath: 'org/renamed' },
    { ...project, connection: { ...project.connection, id: 'other' } },
    {
      ...project,
      connection: {
        ...project.connection,
        gitlabUrl: 'https://elsewhere.example',
      },
    },
    {
      ...project,
      connection: { ...project.connection, credentialsRevision: 'rotated' },
    },
  ];
  fetch.mockClear();
  for (const scope of cases)
    await expect(
      saveEmailSettings(scope, report, watch, signal),
    ).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});
