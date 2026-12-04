const weeks = 12;
const daysPerWeek = 7;
const dayMs = 24 * 60 * 60 * 1000;

export interface GitLabActivityEvent {
  id: number;
  created_at: string;
  action_name?: string;
  project_id?: number | null;
  target_type?: string | null;
  target_iid?: number | null;
  target_title?: string | null;
  push_data?: { ref?: string | null; commit_title?: string | null } | null;
  note?: { noteable_type?: string | null; noteable_iid?: number | null } | null;
}

const dateKey = (timestamp: number) =>
  new Date(timestamp).toISOString().slice(0, 10);

// The grid uses uniform day indexes even across local daylight-saving changes.
const localDay = (date: Date) =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());

export function activityWindow(now: Date) {
  const today = localDay(now);
  const weekday = (now.getDay() + 6) % daysPerWeek;
  const start = today - ((weeks - 1) * daysPerWeek + weekday) * dayMs;
  // GitLab filters by a date in the server's zone, not the viewer's.
  return { start, today, after: dateKey(start - 2 * dayMs) };
}

const actionKeys = {
  approved: 'approved',
  closed: 'closed',
  'commented on': 'commented',
  merged: 'merged',
  opened: 'opened',
  reopened: 'reopened',
} as const;

const idString = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    ? String(value)
    : undefined;

function activityEntry(event: GitLabActivityEvent, time: number) {
  const action = event.action_name;
  const kind = event.push_data
    ? 'push'
    : typeof action === 'string' && Object.hasOwn(actionKeys, action)
      ? actionKeys[action as keyof typeof actionKeys]
      : 'other';
  const projectId = idString(event.project_id);
  const iid = idString(event.note?.noteable_iid ?? event.target_iid);
  const type = event.note?.noteable_type ?? event.target_type;
  const target =
    projectId && iid && (type === 'MergeRequest' || type === 'Issue')
      ? ({ projectId, type, iid } as const)
      : projectId
        ? { projectId, type: 'Project' as const }
        : undefined;
  const title =
    event.target_title?.trim() ||
    event.push_data?.commit_title?.trim() ||
    event.push_data?.ref?.trim() ||
    (type === 'MergeRequest' && iid ? `!${iid}` : undefined) ||
    (type === 'Issue' && iid ? `#${iid}` : undefined);
  return { id: event.id, time, kind, title, target } as const;
}

export type ActivityEntry = ReturnType<typeof activityEntry>;

export function buildActivityCalendar(
  { start, today }: ReturnType<typeof activityWindow>,
  events: Iterable<GitLabActivityEvent>,
  partial = false,
) {
  const byDay = new Map<number, ActivityEntry[]>();
  const weekStart = today - (daysPerWeek - 1) * dayMs;
  let oldestDay = Infinity;
  for (const event of events) {
    const time = Date.parse(event.created_at);
    if (!Number.isFinite(time)) continue;
    const day = localDay(new Date(time));
    oldestDay = Math.min(oldestDay, day);
    if (day < start || day > today) continue;
    let entries = byDay.get(day);
    if (!entries) {
      entries = [];
      byDay.set(day, entries);
    }
    entries.push(activityEntry(event, time));
  }

  const days = Array.from({ length: weeks * daysPerWeek }, (_, index) => {
    const timestamp = start + index * dayMs;
    const entries = byDay.get(timestamp)?.sort((a, b) => b.time - a.time) ?? [];
    const count = entries.length;
    return {
      timestamp,
      count,
      level: activityLevel(count),
      entries,
      // The last day of a descending page may continue on the next page.
      complete: !partial || timestamp > oldestDay,
    };
  });
  return {
    days,
    today,
    todayCount: byDay.get(today)?.length ?? 0,
    todayComplete: !partial || today > oldestDay,
    weekTotal: days.reduce(
      (total, day) => total + (day.timestamp >= weekStart ? day.count : 0),
      0,
    ),
    weekComplete: !partial || weekStart > oldestDay,
    partial,
  };
}

export type ActivityCalendar = ReturnType<typeof buildActivityCalendar>;

const activityLevel = (count: number) =>
  count >= 10 ? 4 : count >= 5 ? 3 : count >= 2 ? 2 : count;

export function restoreActivityCalendar(
  range: ReturnType<typeof activityWindow>,
  counts: unknown,
): ActivityCalendar | undefined {
  const calendar = buildActivityCalendar(range, []);
  if (
    !Array.isArray(counts) ||
    counts.length !== calendar.days.length ||
    !counts.every((count) => Number.isSafeInteger(count) && count >= 0)
  )
    return;
  const days = calendar.days.map((day, index) => ({
    ...day,
    count: counts[index] as number,
    level: activityLevel(counts[index]),
  }));
  const todayIndex = (range.today - range.start) / dayMs;
  return {
    ...calendar,
    days,
    todayCount: days[todayIndex].count,
    weekTotal: days
      .slice(todayIndex - daysPerWeek + 1, todayIndex + 1)
      .reduce((total, day) => total + day.count, 0),
  };
}
