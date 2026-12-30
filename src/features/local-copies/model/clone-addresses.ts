import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import { parseLocalRemote } from '@/shared/lib/local-copies/remote';

export interface CloneAddress {
  protocol: 'HTTPS' | 'HTTP' | 'SSH';
  address: string;
  command: string;
}
function validPath(path: string) {
  return (
    /^[\w.-]+(?:\/[\w.-]+)+$/.test(path) &&
    path.split('/').every((part) => part !== '.' && part !== '..')
  );
}
function validSource(remote: string, projectPath: string) {
  // GitLab may use separate SSH hosts, custom ports and a relative URL root.
  // Never copy credentials or shell expansion characters into a terminal.
  if (
    !/^[a-zA-Z0-9_./:@[\]-]+$/.test(remote) ||
    !remote.endsWith('.git') ||
    /\/(?:\.\.?|\/)(?:\/|$)/.test(remote)
  )
    return;
  const parsed = parseLocalRemote('', remote);
  if (!parsed || !/^[\w[]/.test(parsed.host) || !validPath(parsed.path)) return;
  if (parsed.path !== projectPath && !parsed.path.endsWith(`/${projectPath}`))
    return;
  return parsed.transport;
}
function address(
  value: unknown,
  path: string,
  ssh: boolean,
): CloneAddress | undefined {
  if (
    typeof value !== 'string' ||
    validSource(value, path) !== (ssh ? 'ssh' : 'web')
  )
    return;
  let protocol: CloneAddress['protocol'];
  if (ssh) {
    const scp =
      /^(?:[A-Za-z_][\w.-]*@)?(?:[\w.-]+|\[[a-fA-F0-9:]+\]):[\w.-]+\//.test(
        value,
      );
    const url = URL.parse(value);
    if (
      !scp &&
      (!value.startsWith('ssh://') ||
        !url ||
        url.password ||
        (url.username && !/^[A-Za-z_][\w.-]*$/.test(url.username)))
    )
      return;
    protocol = 'SSH';
  } else {
    const url = URL.parse(value);
    if (!url || url.username || url.password || value.includes('@')) return;
    protocol = url.protocol === 'https:' ? 'HTTPS' : 'HTTP';
  }
  return { protocol, address: value, command: `git clone -- "${value}"` };
}

export function cloneAddresses(project: GitLabProjectDC): CloneAddress[] {
  const path = project.path_with_namespace;
  if (
    !path ||
    !validPath(path) ||
    project.repository_access_level === 'disabled' ||
    project.marked_for_deletion_on ||
    project.marked_for_deletion_at
  )
    return [];
  // A missing protocol may be disabled by GitLab. Never guess it from web_url.
  const rows = [
    address(project.http_url_to_repo, path, false),
    address(project.ssh_url_to_repo, path, true),
  ];
  return rows.filter((item) => item !== undefined);
}
