import {
  createdSince, type NotificationPipeline, notificationJobs, notificationPipelines,
  notificationTag, type Read,
} from '@/shared/api/gitlab/endpoints/notifications/read';
import type {CiEvent, CiRule, Subscription} from '../subscription';
import type { Change } from './poll';

type RunState = {
  status: string;
  tag?: boolean;
  jobs?: Record<number, string>;
  watching?: boolean;
  ref: string;
  updated?: string;
  source?: string;
};

export interface PipelineSnapshot {
  time: number;
  highest: number;
  runs: Record<number, RunState>;
}

function candidate(rule: CiRule, run: RunState) {
  if (rule.source === 'all') return true;
  const mr = run.source === 'merge_request_event' || /^(?:refs\/)?merge-requests\/\d+\//.test(run.ref);
  if (rule.source === 'mr') return mr;
  return !mr && rule.ref === run.ref;
}

function matches(rule: CiRule, run: RunState) {
  if (rule.source === 'branch') return !run.tag;
  if (rule.source === 'tag') return run.tag;
  return true;
}

function completed(status: string) {
  return status === 'success' || status === 'failed' || status === 'canceled';
}

function* readJobs(
  projectId: number, id: number, next: RunState, rules: CiRule[], old: RunState | undefined,
  since: number | undefined, fresh: boolean, changes: Change[],
): Read<void> {
  const {items} = yield* notificationJobs(projectId, id);
  next.jobs = {};
  // Even the target job itself may not have been created on the first scan.
  next.watching = !completed(next.status) && !['skipped','manual','blocked'].includes(next.status);
  for (const job of items) {
    if (!rules.some(rule => rule.job === job.name)) continue;
    next.jobs[job.id] = job.status;
    if (!completed(job.status)) {
      if (job.status !== 'skipped' && job.status !== 'manual') next.watching = true;
      continue;
    }
    if (!since || old?.jobs?.[job.id] === job.status ||
      (!fresh && !old?.jobs?.[job.id] && !(Date.parse(job.finished_at ?? '') > since))) continue;
    if (rules.some(rule => rule.job === job.name &&
      (rule.events.includes('finished') || rule.events.includes(job.status as CiEvent))))
      changes.push({pipelineId:id, jobId:job.id, labels:[job.status], text:job.name + ' · ' + next.ref});
  }
}

export function* readPipelines(
  subscription: Subscription, previous: PipelineSnapshot | undefined, changes: Change[],
): Read<PipelineSnapshot> {
  const {projectId, rules} = subscription;
  const {items, time} = yield* notificationPipelines(projectId, previous?.time);
  const runs = {...previous?.runs};
  let highest = previous?.highest ?? 0;
  const candidates = new Map<number, RunState>();
  const newIds = new Set<number>();
  for (const run of items) {
    highest = Math.max(highest, run.id);
    const before = previous?.runs[run.id];
    if (previous && !before && createdSince(run.created_at, previous, run.id)) newIds.add(run.id);
    candidates.set(run.id, runState(run, before));
  }
  // A job can finish while the pipeline remains running and updated_at is unchanged.
  for (const key of Object.keys(runs)) {
    const id = Number(key);
    if (runs[id].watching && !candidates.has(id)) candidates.set(id, {...runs[id]});
  }
  for (const [id,next] of candidates) {
    const matching = rules.filter(rule => candidate(rule, next));
    if (!matching.length) continue;
    const before = previous?.runs[id];
    const fresh = newIds.has(id);
    const changed = before && next.status !== before.status;
    const final = completed(next.status) || next.status === 'skipped';
    const checkJobs = matching.some(rule => rule.job) &&
      (!final || fresh || changed || before?.watching ||
       (previous && before?.updated !== next.updated));
    if ((checkJobs || changed || fresh) && next.tag === undefined &&
        matching.some(rule => rule.source === 'branch' || rule.source === 'tag'))
      next.tag = yield* notificationTag(projectId, id);
    const eligible = matching.filter(rule => matches(rule, next));
    if (changed || fresh) {
      const result = next.status === 'blocked' ? 'manual' : next.status;
      const send = eligible.some(rule => !rule.job && rule.events.some(event =>
        event === 'started' ? fresh : event === 'changed' ? changed : event === result));
      if (send) changes.push({pipelineId:id, labels:[next.status], text:next.ref});
    }
    if (checkJobs && eligible.some(rule => rule.job))
      yield* readJobs(projectId, id, next, eligible, before, previous?.time, fresh, changes);
    runs[id] = next;
  }
  const finished = Object.keys(runs).map(Number).filter(id => {
    const run = runs[id];
    return !run.watching && (completed(run.status) || run.status === 'skipped');
  });
  // Retain recent completed runs too. GitLab lets users retry old pipelines.
  if (finished.length > 200) {
    finished.sort((a,b) => (runs[b].updated ?? '').localeCompare(runs[a].updated ?? ''));
    for (const id of finished.slice(200)) delete runs[id];
  }
  return {time, highest, runs};
}

function runState(run: NotificationPipeline, previous?: RunState): RunState {
  return {
    ...previous, status:run.status, ref:run.ref, source:run.source, updated:run.updated_at,
    tag:run.tag ?? previous?.tag,
  };
}
