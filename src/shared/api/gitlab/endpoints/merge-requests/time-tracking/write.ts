import { GitLabApiError, gitlabGraphql, gitlabPost } from '../../../client';
import {
  compatible,
  denied,
  globalId,
  invalid,
  stale,
  type TimeAction,
  type TimeReport,
  type TimeScope,
  type TimeStats,
  timePath,
  timeStats,
  uncertain,
} from './contracts';
import { formatDuration, parseDuration, validSpentTotal } from './duration';
import { readTime } from './report';

interface MutationPayload {
  errors?: string[];
  timelog?: { id: string; timeSpent?: number; user?: { id: string } };
}

export function previewTime(report: TimeReport, action: TimeAction) {
  let { time_estimate: estimate, total_time_spent: spent } = report.stats;
  switch (action.kind) {
    case 'log': {
      const seconds = parseDuration(action.duration);
      if (
        !report.canLog ||
        (!report.canManage && (!report.entries || (seconds && seconds < 0)))
      )
        throw denied();
      if (
        !seconds ||
        Array.from(action.summary).length > 255 ||
        (action.spentAt !== undefined &&
          (!report.entries ||
            seconds < 0 ||
            !Number.isFinite(Date.parse(action.spentAt)) ||
            Date.parse(action.spentAt) > Date.now()))
      )
        throw invalid();
      spent += seconds;
      if (!validSpentTotal(spent)) throw invalid();
      break;
    }
    case 'delete': {
      const selected = report.entries?.find(
        (item) => item.id === action.entry.id,
      );
      if (
        !selected ||
        JSON.stringify(selected) !== JSON.stringify(action.entry)
      )
        throw stale();
      if (!selected.canDelete) throw denied();
      spent -= selected.seconds;
      break;
    }
    case 'resetSpent':
      if (!report.canManage) throw denied();
      spent = 0;
      break;
    case 'resetEstimate':
      if (!report.canManage) throw denied();
      estimate = 0;
      break;
    case 'estimate': {
      if (!report.canManage) throw denied();
      const duration = parseDuration(action.duration);
      if (!duration || duration < 0 || duration === estimate) throw invalid();
      estimate = duration;
      break;
    }
  }
  return { estimate, spent };
}

function validateMutation(payload?: MutationPayload) {
  if (payload?.errors?.length) throw denied();
  if (!payload?.timelog || !Array.isArray(payload.errors)) throw uncertain();
  return payload.timelog;
}

async function send(
  scope: TimeScope,
  report: TimeReport,
  action: TimeAction,
  expected: ReturnType<typeof previewTime>,
) {
  const { connection } = scope;
  if (action.kind === 'delete') {
    const response = await gitlabGraphql<{ timelogDelete: MutationPayload }>(
      connection,
      `mutation DeleteMrTime($input:TimelogDeleteInput!) {
        timelogDelete(input:$input) { errors timelog { id } }
      }`,
      { input: { id: action.entry.id } },
    );
    if (
      globalId('Timelog', validateMutation(response.timelogDelete).id) !==
      action.entry.id
    )
      throw uncertain();
    return;
  }
  const delta = expected.spent - report.stats.total_time_spent;
  if (action.kind === 'log' && report.entries && delta > 0) {
    const response = await gitlabGraphql<{ timelogCreate: MutationPayload }>(
      connection,
      `mutation LogMrTime($input:TimelogCreateInput!) {
        timelogCreate(input:$input) { errors timelog { id timeSpent user { id } } }
      }`,
      {
        input: {
          issuableId: globalId('MergeRequest', scope.requestId),
          timeSpent: formatDuration(delta),
          summary: action.summary.trim(),
          spentAt: action.spentAt,
        },
      },
    );
    const result = validateMutation(response.timelogCreate);
    const id = globalId('Timelog', result.id);
    if (
      report.entries.some((entry) => entry.id === id) ||
      result.timeSpent !== delta ||
      globalId('User', result.user?.id) !== globalId('User', report.actor)
    )
      throw uncertain();
    return;
  }
  // The timelogCreate mutation only accepts positive amounts. GitLab's
  // add_spent_time endpoint accepts negative adjustments without a date.
  const endpoint = {
    log: 'add_spent_time',
    estimate: 'time_estimate',
    resetEstimate: 'reset_time_estimate',
    resetSpent: 'reset_spent_time',
  }[action.kind];
  const fields =
    action.kind === 'log'
      ? {
          duration: formatDuration(delta),
          summary: action.summary.trim() || undefined,
        }
      : action.kind === 'estimate'
        ? { duration: formatDuration(expected.estimate) }
        : {};
  const result = timeStats(
    await gitlabPost<TimeStats>(
      connection,
      `${timePath(scope)}/${endpoint}`,
      fields,
    ),
  );
  if (
    result.time_estimate !== expected.estimate ||
    result.total_time_spent !== expected.spent
  )
    throw uncertain();
}

async function verifyReset(
  scope: TimeScope,
  report: TimeReport,
  fresh: TimeReport,
  signal: AbortSignal,
  isCurrent: () => boolean,
) {
  if (!report.entries) return;
  // Match each page inspected by the user, including the last cursor,
  // before resetting time for every contributor.
  let page = fresh;
  let count = 0;
  for (const after of new Set([
    null,
    ...report.entries.map((item) => item.after),
  ])) {
    if (after) {
      if (page.next !== after) throw stale();
      page = await readTime(scope, signal, after);
      signal.throwIfAborted();
      if (!isCurrent() || !compatible(report, page)) throw stale();
    }
    if (!page.entries) throw stale();
    const shown = report.entries.slice(count, count + page.entries.length);
    if (JSON.stringify(shown) !== JSON.stringify(page.entries)) throw stale();
    count += shown.length;
  }
  if (count !== report.entries.length || page.next !== report.next)
    throw stale();
}

export async function writeTime(
  scope: TimeScope,
  report: TimeReport,
  action: TimeAction,
  signal: AbortSignal,
  isCurrent: () => boolean,
) {
  if (!isCurrent()) throw stale();
  const expected = previewTime(report, action);
  const cursor = action.kind === 'delete' ? action.entry.after : null;
  const fresh = await readTime(scope, signal, cursor);
  signal.throwIfAborted();
  if (!isCurrent() || !compatible(report, fresh)) throw stale();
  // Match the exact log again including the actor, date and effective permission.
  previewTime(fresh, action);
  if (action.kind === 'resetSpent') {
    await verifyReset(scope, report, fresh, signal, isCurrent);
    signal.throwIfAborted();
    if (!isCurrent()) throw stale();
  }
  // There is no idempotency key. Never replay a write with an unknown outcome.
  try {
    await send(scope, fresh, action, expected);
  } catch (error) {
    if (error instanceof GitLabApiError) {
      if ([401, 403, 404].includes(error.status)) throw denied();
      if ([400, 422].includes(error.status)) throw invalid();
      if (error.status === 409) throw stale();
    }
    if (
      error instanceof Error &&
      'key' in error &&
      error.key === 'mrTime.denied'
    )
      throw denied();
    throw uncertain();
  }
}
