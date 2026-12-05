import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabFetch } from '../../client';
import type { GitLabProjectReadmeDC } from '../../data-contracts';
import { getRepositoryFileContent } from './get-repository-file-content';

const decodeGitLabBase64Content = (value: string) => {
  const normalized = value.replace(/\s/g, '');
  const binary = atob(normalized);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};

export const decodeProjectReadmeContent = (
  value: unknown,
): GitLabProjectReadmeDC | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { content, encoding, file_name, file_path } = value as Record<
    string,
    unknown
  >;
  if (typeof content !== 'string') return null;
  const name =
    typeof file_name === 'string' && file_name
      ? file_name
      : (typeof file_path === 'string' && file_path.split('/').at(-1)) ||
        'README.md';

  try {
    return {
      file_name: name,
      file_path: typeof file_path === 'string' && file_path ? file_path : name,
      content:
        encoding === 'base64' ? decodeGitLabBase64Content(content) : content,
      ...(typeof encoding === 'string' ? { encoding } : {}),
    };
  } catch {
    return null;
  }
};

export const README_FALLBACK_PATHS = [
  'README.md',
  'Readme.md',
  'readme.md',
  'README.MD',
] as const;

const fetchProjectReadmeFromFile = async (
  connection: GitLabConnection,
  projectId: number,
  ref: string,
  signal?: AbortSignal,
): Promise<GitLabProjectReadmeDC | null> => {
  for (const filePath of README_FALLBACK_PATHS) {
    try {
      const content = await getRepositoryFileContent(
        connection,
        projectId,
        filePath,
        ref,
        signal,
      );

      return {
        file_name: filePath.split('/').pop() ?? filePath,
        file_path: filePath,
        content,
      };
    } catch {}
  }

  return null;
};

export const getProjectReadme = async (
  connection: GitLabConnection,
  projectId: number,
  options?: { ref?: string | null; signal?: AbortSignal },
): Promise<GitLabProjectReadmeDC | null> => {
  const signal = options?.signal;
  const ref = options?.ref?.trim() || null;
  const readmePath = ref
    ? `/projects/${projectId}/repository/readme?ref=${encodeURIComponent(ref)}`
    : `/projects/${projectId}/repository/readme`;

  try {
    const response = await gitlabFetch(connection, readmePath, signal);
    const readme = decodeProjectReadmeContent(await response.json());
    if (readme) return readme;
  } catch {}

  const refsToTry = ref ? [ref, 'HEAD'] : ['HEAD'];

  for (const nextRef of refsToTry) {
    const readme = await fetchProjectReadmeFromFile(
      connection,
      projectId,
      nextRef,
      signal,
    );

    if (readme) return readme;
  }

  return null;
};
