import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  normalizeGitlabBaseUrl,
  parseWebUrl,
} from '@/shared/lib/gitlab/links/gitlab-url';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  gitlabFetch,
  resolveGitlabRequestUrl,
} from '../../../client';

export type PatchFormat = 'diff' | 'patch';
export type PatchTarget =
  | { kind: 'commit'; sha: string }
  | {
      kind: 'compare';
      from: string;
      to: string;
      straight: boolean;
      fromProjectId?: number;
    }
  | {
      kind: 'mr';
      projectId: number;
      iid: number;
      version?: number;
      from?: string;
      revision: string;
    };

export type PatchSource = {
  connection: GitLabConnection;
  projectPath: string;
  target: PatchTarget;
  signal?: AbortSignal;
};

const positive = (value: number) => Number.isSafeInteger(value) && value > 0;

// Rebuild the URL from the trusted account and validated IDs. In particular,
// never reuse credentials, redirects or query parameters from an MR web_url.
function projectAddress({ connection, projectPath }: PatchSource) {
  const base = parseWebUrl(normalizeGitlabBaseUrl(connection.gitlabUrl));
  const parts = projectPath.split('/');
  if (
    !base ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    (connection.provider && connection.provider !== 'gitlab') ||
    parts.length < 2 ||
    parts.some(
      (part) => !part || part === '.' || part === '..' || /[\\?#%]/.test(part),
    )
  )
    return;
  return { base, project: `/${parts.map(encodeURIComponent).join('/')}/-/` };
}

function location(project: string, target: PatchTarget, format: PatchFormat) {
  if (target.kind === 'commit') {
    if (!isFullCommitSha(target.sha)) return;
    return {
      path: `${project}commit/${target.sha}.${format}`,
      name: target.sha.slice(0, 8),
    };
  }
  if (target.kind === 'compare') {
    const { from, to, straight, fromProjectId } = target;
    if (fromProjectId !== undefined && !positive(fromProjectId)) return;
    const origin =
      fromProjectId === undefined ? '' : `&from_project_id=${fromProjectId}`;
    if (!isFullCommitSha(from) || !isFullCommitSha(to) || from === to) return;
    const range = `${from}${straight ? '..' : '...'}${to}`;
    return {
      path: `${project}compare/${range}?format=${format}${origin}`,
      name: `${from.slice(0, 8)}-${to.slice(0, 8)}`,
    };
  }
  const { projectId, iid, version, from } = target;
  if (!positive(projectId) || !positive(iid)) return;
  const mr = `${project}merge_requests/${iid}`;
  const name = `mr-${iid}`;
  if (version === undefined) {
    if (from !== undefined) return;
    return {
      path: `${mr}.${format}`,
      name,
      rest:
        format === 'diff'
          ? `/projects/${projectId}/merge_requests/${iid}/raw_diffs`
          : undefined,
    };
  }
  if (!positive(version) || (from !== undefined && !isFullCommitSha(from)))
    return;
  const query = new URLSearchParams({ diff_id: String(version) });
  if (from) query.set('start_sha', from);
  return {
    path: `${mr}/diffs.${format}?${query}`,
    name: `${name}${from ? `-from-${from.slice(0, 8)}` : ''}-v${version}`,
  };
}

export function patchAddress(source: PatchSource, format: PatchFormat) {
  const projectUrl = projectAddress(source);
  if (!projectUrl) return;
  const { base, project } = projectUrl;
  const result = location(project, source.target, format);
  if (!result) return;
  const { path, rest, name } = result;
  return {
    path,
    rest,
    name: `${name}.${format}`,
    url: base.href.replace(/\/+$/, '') + path,
  };
}

export async function downloadPatch(
  source: PatchSource,
  format: PatchFormat,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const address = patchAddress(source, format);
  const invalid = () => new LocalizedError('patchExport.failed');
  if (!address) throw invalid();
  const { connection } = source;
  const { path, rest, name } = address;
  const options = { redirect: 'error', cache: 'no-store' } as const;
  // GitLab exposes raw_diffs through REST. Commit-preserving patches, older
  // diff versions and compare exports use its documented web routes.
  const response = rest
    ? await gitlabFetch(connection, rest, signal, options)
    : await fetch(resolveGitlabRequestUrl(connection.gitlabUrl, path), {
        ...options,
        signal,
        credentials: 'omit',
        headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
          'PRIVATE-TOKEN': connection.gitToken,
        }),
      });
  if (
    response.status !== 200 ||
    response.redirected ||
    /html|json|xml/i.test(response.headers.get('content-type') ?? '')
  )
    throw invalid();
  // Some self-hosted installations serve a sign-in form with status 200.
  // Inspect a small prefix only, retaining the original bytes of binary diffs.
  const blob = await response.blob();
  const start = (await blob.slice(0, 256).text()).trimStart();
  signal.throwIfAborted();
  if (
    !(format === 'diff'
      ? /^diff --(?:git|cc|combined) /.test(start)
      : /^From (?:[a-f\d]{40}|[a-f\d]{64}) /i.test(start))
  )
    throw invalid();
  return { blob, name };
}
