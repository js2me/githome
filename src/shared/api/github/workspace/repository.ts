import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { getImageMimeType } from '@/shared/lib/image-path';
import { type CloudRequest, CloudRequestError } from '../../forge/cloud-client';
import { repositoryPath } from '../paths';
import { githubList } from './list';

interface Branch {
  name: string;
  commit: { sha: string };
}
interface TreeEntry {
  path: string;
  sha: string;
  type: 'tree' | 'blob' | 'commit';
  mode: string;
  size?: number;
}
interface GithubBlob {
  encoding: string;
  content: string;
  size: number;
}

const maxPreviewBytes = 2 * 1024 * 1024;
function decodeBytes(blob: GithubBlob) {
  if (blob.encoding !== 'base64' || blob.size > maxPreviewBytes) {
    throw new LocalizedError('forge.previewUnavailable');
  }
  try {
    return Uint8Array.from(atob(blob.content.replace(/\s/g, '')), (char) =>
      char.charCodeAt(0),
    );
  } catch {
    throw new LocalizedError('forge.previewUnavailable');
  }
}

function decodeText(bytes: Uint8Array) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (!text.includes('\0')) return text;
  } catch {
    // Non-UTF-8 blobs cannot be previewed as text.
  }
  throw new LocalizedError('forge.previewUnavailable');
}

function decodeBlob(blob: GithubBlob, path: string) {
  const bytes = decodeBytes(blob);
  const type =
    /\.(png|jpe?g|gif|webp|bmp|ico)$/i.test(path) && getImageMimeType(path);
  return type
    ? {
        image: `data:${type};base64,${blob.content.replace(/\s/g, '')}`,
        text: null,
      }
    : { image: null, text: decodeText(bytes) };
}

const blobPath = (repository: string, sha: string) =>
  `${repositoryPath(repository)}/git/blobs/${encodeURIComponent(sha)}`;

const contentsPath = (id: string, path: string, sha: string) =>
  `${repositoryPath(id)}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(sha)}`;

export const createGithubRepositoryApi = (request: CloudRequest) => ({
  getDefaultBranch: async (id: string, signal: AbortSignal) =>
    (await request<{ default_branch: string }>(repositoryPath(id), signal)).data
      .default_branch,
  listBranches: (id: string, cursor: string | undefined, signal: AbortSignal) =>
    githubList<Branch>(
      request,
      cursor ?? `${repositoryPath(id)}/branches?per_page=100`,
      signal,
    ),
  getBranch: async (id: string, branch: string, signal: AbortSignal) => {
    try {
      const { data } = await request<Branch>(
        `${repositoryPath(id)}/branches/${encodeURIComponent(branch)}`,
        signal,
      );
      return data.commit.sha;
    } catch (error) {
      if (error instanceof CloudRequestError && error.status === 404)
        return null;
      throw error;
    }
  },
  getCommitTree: async (id: string, sha: string, signal: AbortSignal) =>
    (
      await request<{ tree: { sha: string } }>(
        `${repositoryPath(id)}/git/commits/${encodeURIComponent(sha)}`,
        signal,
      )
    ).data.tree.sha,
  listTree: async (id: string, sha: string, signal: AbortSignal) => {
    const { data } = await request<{ tree: TreeEntry[]; truncated?: boolean }>(
      `${repositoryPath(id)}/git/trees/${encodeURIComponent(sha)}`,
      signal,
    );
    if (data.truncated)
      throw new LocalizedError('files.couldNotLoadTheFolderContents');
    return [...data.tree].sort(
      (a, b) =>
        Number(b.type === 'tree') - Number(a.type === 'tree') ||
        a.path.localeCompare(b.path),
    );
  },
  listFilePaths: async (id: string, sha: string, signal: AbortSignal) => {
    const { data } = await request<{ tree: TreeEntry[]; truncated?: boolean }>(
      `${repositoryPath(id)}/git/trees/${encodeURIComponent(sha)}?recursive=1`,
      signal,
    );
    return {
      paths: data.tree
        .filter(({ type }) => type === 'blob')
        .map(({ path }) => path),
      truncated: Boolean(data.truncated),
    };
  },
  getBlob: async (id: string, entry: TreeEntry, signal: AbortSignal) => {
    if (entry.size != null && entry.size > maxPreviewBytes) {
      throw new LocalizedError('forge.previewUnavailable');
    }
    const { data } = await request<GithubBlob>(blobPath(id, entry.sha), signal);
    const bytes = decodeBytes(data);
    const type =
      entry.mode === '120000' ? undefined : getImageMimeType(entry.path);
    return type
      ? { blob: new Blob([bytes], { type }) }
      : { content: decodeText(bytes) };
  },
  getCommitFile: async (
    id: string,
    path: string,
    sha: string,
    signal: AbortSignal,
  ) => {
    const url = contentsPath(id, path, sha);
    const { data } = await request<GithubBlob & { sha?: string }>(url, signal);
    // The Contents API omits the body of files over 1 MB even when a blob preview fits our limit.
    if (data.encoding === 'none' && data.sha && data.size <= maxPreviewBytes) {
      const blob = await request<GithubBlob>(blobPath(id, data.sha), signal);
      return decodeBlob(blob.data, path);
    }
    return decodeBlob(data, path);
  },
  getFileBlobId: async (
    id: string,
    path: string,
    sha: string,
    signal: AbortSignal,
  ) => {
    const { data } = await request<{ sha?: string }>(
      contentsPath(id, path, sha),
      signal,
    );
    if (!data.sha) throw new LocalizedError('review.fileVersionIsUnavailable');
    return data.sha;
  },
  getMergeBase: async (
    id: string,
    base: string,
    head: string,
    signal: AbortSignal,
  ) =>
    (
      await request<{ merge_base_commit: { sha: string } }>(
        `${repositoryPath(id)}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}?per_page=1`,
        signal,
      )
    ).data.merge_base_commit.sha,
});
