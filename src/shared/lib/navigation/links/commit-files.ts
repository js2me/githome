export function gitlabCommitFilesHref(
  projectId: number | null | undefined,
  account: string | null | undefined,
  commit: string | null | undefined,
  file?: string,
) {
  if (!projectId || !account || !commit) return undefined;
  const query = new URLSearchParams({ account, commit });
  if (file) query.set('file', file);
  return `/repository/${projectId}/files?${query}`;
}

export function githubCommitFilesHref(
  connectionId: string,
  repository: string,
  commit: string,
  branch?: string | null,
  file?: string,
) {
  const repo = repository.split('/').map(encodeURIComponent).join('/');
  const query = new URLSearchParams({ view: 'files', commit });
  if (branch) query.set('branch', branch);
  if (file) query.set('file', file);
  return `/forge/${encodeURIComponent(connectionId)}/${repo}?${query}`;
}
