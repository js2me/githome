import {
  type NotificationCommit,
  notificationCommit,
  type Read,
} from '@/shared/api/gitlab/endpoints/notifications/read';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import type { Change, Snapshot } from './poll';

export function commitSubject(
  commit?: NotificationCommit | null,
  sha?: string,
) {
  if (sha && commit?.id && commit.id !== sha) return;
  for (const value of [commit?.title, commit?.message]) {
    if (typeof value !== 'string') continue;
    const first = value
      .trim()
      .split(/[\r\n]/, 1)[0]
      .trim();
    if (first) return first.slice(0, 200);
  }
}

// Only enrich selected events, after all required reads. A slow or restricted
// repository endpoint must not hold up the rest of a background check.
export function* addCommitSubjects(
  projectId: number,
  snapshot: Snapshot,
  changes: Change[],
): Read<void> {
  if (!changes.length) return;
  const subjects = new Map<string, string | undefined>();
  const runs = snapshot.ci?.runs ?? {};
  for (const id of Object.keys(runs)) {
    const { sha, subject } = runs[Number(id)];
    if (sha && subject) subjects.set(sha, subject);
  }
  const deadline = Date.now() + 10_000;
  let unavailable = false;
  for (const change of changes) {
    const run = change.pipelineId ? runs[change.pipelineId] : undefined;
    const request =
      change.iid && change.labels.includes('commits')
        ? snapshot.merge?.requests[change.iid]
        : undefined;
    const sha = run?.sha ?? request?.sha;
    if (run?.subject) {
      change.subject = run.subject;
      continue;
    }
    if (!sha || !isFullCommitSha(sha)) continue;
    if (!subjects.has(sha) && !unavailable && Date.now() < deadline) {
      const page = yield* notificationCommit(projectId, sha);
      unavailable = !!page.unavailable;
      const commit = page.data as NotificationCommit | null;
      subjects.set(sha, commitSubject(commit, sha));
    }
    const subject = subjects.get(sha);
    if (!subject) continue;
    change.subject = subject;
    if (run) run.subject = subject;
  }
}
