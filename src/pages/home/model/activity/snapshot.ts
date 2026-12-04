import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  type ActivityCalendar,
  activityWindow,
  restoreActivityCalendar,
} from './calendar';

const key = (connection: GitLabConnection) =>
  `githome:activity-summary:v1:${connection.id}`;

const scope = (connection: GitLabConnection) =>
  JSON.stringify([
    connection.gitlabUrl,
    connection.credentialsRevision,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  ]);

export function readActivitySnapshot(connection: GitLabConnection) {
  try {
    const snapshot = JSON.parse(
      sessionStorage.getItem(key(connection)) ?? 'null',
    );
    const range = activityWindow(new Date());
    if (snapshot?.scope === scope(connection) && snapshot.today === range.today)
      return restoreActivityCalendar(range, snapshot.counts);
  } catch {
    // Storage may be unavailable or contain an invalid snapshot.
  }
}

export function saveActivitySnapshot(
  connection: GitLabConnection,
  calendar: ActivityCalendar,
) {
  if (calendar.partial) return;
  try {
    sessionStorage.setItem(
      key(connection),
      JSON.stringify({
        scope: scope(connection),
        today: calendar.today,
        counts: calendar.days.map(({ count }) => count),
      }),
    );
  } catch {
    // The network result remains usable even when storage is unavailable.
  }
}
