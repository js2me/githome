import {
  type NotificationPipeline,
  notificationJobs,
  notificationPipelines,
  notificationTag,
  type Read,
} from '@/shared/api/gitlab/endpoints/notifications/read';
import { matchesRefPattern } from '@/shared/lib/gitlab/ref-pattern';
import type { CiEvent, CiRule, Subscription } from '../subscription';
import { commitSubject } from './commits';
import { type Cursor, createdSince, trimHistory } from './cursor';
import type { Change } from './poll';

type RunState = {
  status: string;
  tag?: boolean;
  jobs?: Record<number, string>;
  watching?: boolean;
  ref: string;
  sha?: string;
  subject?: string;
  updated?: string;
  source?: string;
};

export interface PipelineSnapshot extends Cursor {
  runs: Record<number, RunState>;
}

const mergeRequestRef = /^(?:refs\/)?merge-requests\/(\d+)\//;

export function pipelineLabel(path: string, ref: string) {
  const project = path.slice(path.lastIndexOf('/') + 1);
  const iid = mergeRequestRef.exec(ref)?.[1];
  if (iid) return `${project} !${iid}`;
  const name = ref?.replace(/^refs\/(?:heads|tags)\//, '');
  return name ? `${project} · ${name}` : project;
}

function candidate(rule: CiRule, run: RunState) {
  if (rule.source === 'all') return true;
  const mr =
    run.source === 'merge_request_event' || mergeRequestRef.test(run.ref);
  if (rule.source === 'mr') return mr;
  if (mr) return false;
  if (rule.source === 'allTags') return true;
  if (rule.source === 'tagPattern')
    return !!run.ref && matchesRefPattern(run.ref, rule.ref);
  return rule.ref === run.ref;
}

function isTagRule({ source }: CiRule) {
  return source === 'tag' || source === 'allTags' || source === 'tagPattern';
}

function matches(rule: CiRule, run: RunState) {
  if (rule.source === 'branch') return !run.tag;
  if (isTagRule(rule)) return run.tag === true;
  return true;
}

function matchesEvent(
  rule: CiRule,
  status: string,
  fresh: boolean,
  changed: boolean,
) {
  if (rule.job || !(fresh || changed)) return false;
  const result = status === 'blocked' ? 'manual' : status;
  return rule.events.some((event) => {
    if (event === 'started') return fresh;
    if (event === 'changed') return changed;
    return event === result;
  });
}

function completed(status: string) {
  return status === 'success' || status === 'failed' || status === 'canceled';
}

function* readJobs(
  projectId: number,
  id: number,
  next: RunState,
  rules: CiRule[],
  old: RunState | undefined,
  since: number | undefined,
  fresh: boolean,
  changes: Change[],
): Read<void> {
  const { items, missing } = yield* notificationJobs(projectId, id);
  if (missing) {
    next.watching = false;
    return;
  }
  next.jobs = {};
  // Even the target job itself may not have been created on the first scan.
  next.watching =
    !completed(next.status) &&
    !['skipped', 'manual', 'blocked'].includes(next.status);
  for (const job of items) {
    next.subject ??= commitSubject(job.commit, next.sha);
    if (!rules.some((rule) => rule.job === job.name)) continue;
    next.jobs[job.id] = job.status;
    if (!completed(job.status)) {
      if (job.status !== 'skipped' && job.status !== 'manual')
        next.watching = true;
      continue;
    }
    if (
      !since ||
      old?.jobs?.[job.id] === job.status ||
      (!fresh && !old?.jobs && !(Date.parse(job.finished_at ?? '') > since))
    )
      continue;
    if (
      rules.some(
        (rule) =>
          rule.job === job.name &&
          (rule.events.includes('finished') ||
            rule.events.includes(job.status as CiEvent)),
      )
    )
      changes.push({
        pipelineId: id,
        jobId: job.id,
        jobName: job.name,
        labels: [job.status],
        text: next.ref,
      });
  }
}

function pendingRuns(
  items: NotificationPipeline[],
  previous?: PipelineSnapshot,
) {
  const runs = previous?.runs ?? {};
  let highest = previous?.highest ?? 0;
  const candidates = new Map<number, RunState>();
  const newIds = new Set<number>();
  for (const run of items) {
    if (!Number.isSafeInteger(run.id) || run.id <= 0)
      throw new Error('Invalid pipeline');
    highest = Math.max(highest, run.id);
    const before = previous?.runs[run.id];
    if (previous && !before && createdSince(run.created_at, previous, run.id))
      newIds.add(run.id);
    candidates.set(run.id, runState(run, before));
  }
  // A job can finish while the pipeline remains running and updated_at is unchanged.
  for (const key of Object.keys(runs)) {
    const id = Number(key);
    if (runs[id].watching && !candidates.has(id))
      candidates.set(id, { ...runs[id] });
  }
  return { highest, candidates, newIds };
}

export function* readPipelines(
  subscription: Subscription,
  previous: PipelineSnapshot | undefined,
  changes: Change[],
): Read<PipelineSnapshot> {
  const { projectId, rules } = subscription;
  // A single ref may have no runs among the last 100 unfiltered pipelines.
  const ref = rules.every(
    (rule) =>
      (rule.source === 'branch' || rule.source === 'tag') &&
      rule.ref === rules[0].ref,
  )
    ? rules[0].ref
    : undefined;
  const { items, time } = yield* notificationPipelines(
    projectId,
    previous?.time,
    ref,
  );
  const runs = { ...previous?.runs };
  const { highest, candidates, newIds } = pendingRuns(items, previous);
  for (const [id, next] of candidates) {
    const matching = rules.filter((rule) => candidate(rule, next));
    if (!matching.length) continue;
    const before = previous?.runs[id];
    const fresh = newIds.has(id);
    const final = completed(next.status) || next.status === 'skipped';
    // A complete run can fit between two checks. Older runs outside the
    // baseline page can also finish now, without being new starts.
    const changed = before
      ? next.status !== before.status
      : (final || next.status === 'manual' || next.status === 'blocked') &&
        (fresh ||
          (!!previous && Date.parse(next.updated ?? '') > previous.time));
    const checkJobs =
      matching.some((rule) => rule.job) &&
      (!final ||
        fresh ||
        changed ||
        before?.watching ||
        (previous && before?.updated !== next.updated));
    if (
      (checkJobs || changed || fresh) &&
      next.tag === undefined &&
      matching.some((rule) => rule.source === 'branch' || isTagRule(rule))
    ) {
      next.tag = yield* notificationTag(projectId, id);
      if (next.tag === undefined) {
        delete runs[id];
        continue;
      }
    }
    const eligible = matching.filter((rule) => matches(rule, next));
    if (
      eligible.some((rule) => matchesEvent(rule, next.status, fresh, changed))
    )
      changes.push({
        pipelineId: id,
        labels: [next.status],
        text: next.ref,
      });
    if (checkJobs && eligible.some((rule) => rule.job))
      yield* readJobs(
        projectId,
        id,
        next,
        eligible,
        before,
        previous?.time,
        fresh,
        changes,
      );
    runs[id] = next;
  }
  trimHistory(
    runs,
    (run) =>
      !run.watching && (completed(run.status) || run.status === 'skipped'),
  );
  return { time, highest, runs };
}

function runState(run: NotificationPipeline, previous?: RunState): RunState {
  return {
    ...previous,
    status: run.status,
    ref: run.ref,
    sha: run.sha,
    subject:
      commitSubject(run.commit, run.sha) ??
      (previous?.sha === run.sha ? previous?.subject : undefined),
    source: run.source,
    updated: run.updated_at,
    tag: run.tag ?? previous?.tag,
  };
}
