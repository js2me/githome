export function getMergeRequestStateColor(state: string) {
  if (state === 'draft') return 'text-[var(--color-mr-draft)]';
  if (state === 'merged') return 'text-[var(--color-mr-merged)]';
  if (state === 'closed') return 'text-[var(--color-danger-fg)]';
  return 'text-fg-muted';
}
