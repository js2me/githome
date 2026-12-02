const HISTORY_LIMIT = 300;

export interface ProjectVisit {
  account: string;
  projectId: number;
  count: number;
}

export function recordProjectVisit(
  history: readonly ProjectVisit[],
  account: string,
  projectId: number,
): ProjectVisit[] {
  const index = history.findIndex(
    (visit) => visit.account === account && visit.projectId === projectId,
  );
  return [
    { account, projectId, count: (history[index]?.count ?? 0) + 1 },
    ...history.filter((_, i) => i !== index),
  ].slice(0, HISTORY_LIMIT);
}

export function rankedProjectIds(
  history: readonly ProjectVisit[],
  account: string,
): number[] {
  return (
    history
      .filter((visit) => visit.account === account)
      // Stable sort preserves most recent first for tied visit counts.
      .sort((a, b) => b.count - a.count)
      .map((visit) => visit.projectId)
  );
}
