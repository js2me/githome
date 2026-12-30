import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  isAndroidInBackground,
  waitForForeground,
} from '@/shared/lib/query/foreground';

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{
    message: string;
    extensions?: { code?: string; typeName?: string; fieldName?: string };
  }>;
}

export class GitLabGraphqlError extends Error {
  constructor(
    readonly errors: NonNullable<GraphQLResponse<unknown>['errors']>,
  ) {
    super(errors.map((error) => error.message).join('; '));
    this.name = 'GitLabGraphqlError';
  }
}

class GitLabResponseError extends LocalizedError {
  constructor(
    key:
      | 'gitlab.gitlabAssetError'
      | 'gitlab.gitlabGraphqlError'
      | 'gitlab.gitlabWebApiError',
    readonly status: number,
    detail?: string,
  ) {
    super(key, { v1: status }, detail);
  }
}

export const GIT_PROXY_PREFIX = '/git-proxy';

export { normalizeGitlabBaseUrl };

const getGitlabOrigin = (gitlabUrl: string) => {
  const url = new URL(normalizeGitlabBaseUrl(gitlabUrl));
  return {
    protocol: url.protocol.replace(':', ''),
    host: url.host,
  };
};

const shouldUseGitlabProxy = () =>
  import.meta.env.DEV || import.meta.env.VITE_ELECTRON === true;

const GITLAB_UPLOAD_AVATAR_TO_API: Array<{
  pattern: RegExp;
  toApiPath: (id: string) => string;
}> = [
  {
    pattern: /^\/uploads\/-\/system\/project\/avatar\/(\d+)\//,
    toApiPath: (id) => `/api/v4/projects/${id}/avatar`,
  },
  {
    pattern: /^\/uploads\/-\/system\/group\/avatar\/(\d+)\//,
    toApiPath: (id) => `/api/v4/groups/${id}/avatar`,
  },
];

const resolveGitlabAssetApiPath = (pathname: string): string => {
  for (const { pattern, toApiPath } of GITLAB_UPLOAD_AVATAR_TO_API) {
    const match = pathname.match(pattern);
    if (match?.[1]) {
      return toApiPath(match[1]);
    }
  }

  return pathname;
};

const normalizeAssetUrl = (assetUrl: string, gitlabBase: string): string => {
  const trimmed = assetUrl.trim();

  if (trimmed.startsWith('//')) {
    return `${new URL(gitlabBase).protocol}${trimmed}`;
  }

  return trimmed;
};

const parseGitlabAssetLocation = (
  assetUrl: string,
  gitlabBase: string,
): { host: string; pathname: string; search: string } | null => {
  const normalizedAssetUrl = normalizeAssetUrl(assetUrl, gitlabBase);
  const gitlabOrigin = new URL(gitlabBase).origin;
  const { host } = getGitlabOrigin(gitlabBase);

  if (normalizedAssetUrl.startsWith('/')) {
    const questionIndex = normalizedAssetUrl.indexOf('?');
    return {
      host,
      pathname:
        questionIndex >= 0
          ? normalizedAssetUrl.slice(0, questionIndex)
          : normalizedAssetUrl,
      search:
        questionIndex >= 0 ? normalizedAssetUrl.slice(questionIndex + 1) : '',
    };
  }

  try {
    const parsed = new URL(normalizedAssetUrl);

    if (parsed.origin !== gitlabOrigin && parsed.host !== host) {
      return null;
    }

    return {
      host: parsed.host,
      pathname: parsed.pathname,
      search: parsed.search.slice(1),
    };
  } catch {
    return null;
  }
};

export const resolveGitlabAssetUrl = (
  connection: GitLabConnection,
  assetUrl: string | null | undefined,
): string | null => {
  if (!assetUrl?.trim()) {
    return null;
  }

  const gitlabBase = normalizeGitlabBaseUrl(connection.gitlabUrl);
  const location = parseGitlabAssetLocation(assetUrl, gitlabBase);

  if (!location) {
    return normalizeAssetUrl(assetUrl, gitlabBase);
  }

  if (!shouldUseGitlabProxy()) {
    return normalizeAssetUrl(assetUrl, gitlabBase);
  }

  const apiPath = resolveGitlabAssetApiPath(location.pathname);
  const query = location.search ? `?${location.search}` : '';
  return `${GIT_PROXY_PREFIX}/${location.host}${apiPath}${query}`;
};

export const isGitlabProxiedAssetUrl = (url: string) =>
  url.startsWith(`${GIT_PROXY_PREFIX}/`);

export const fetchGitlabAssetBlob = async (
  connection: GitLabConnection,
  assetUrl: string,
  signal?: AbortSignal,
): Promise<Blob> => {
  const url = resolveGitlabAssetUrl(connection, assetUrl);
  if (!url) {
    throw new LocalizedError('gitlab.theGitlabAssetUrlIsEmpty');
  }

  return requestGitlabAsset(connection, url, signal);
};

export const fetchProxiedGitlabAssetBlob = (
  connection: GitLabConnection,
  url: string,
  signal?: AbortSignal,
) => {
  const { host } = getGitlabOrigin(connection.gitlabUrl);
  if (!url.startsWith(`${GIT_PROXY_PREFIX}/${host}/`)) {
    return Promise.reject(new Error('Invalid GitLab asset URL'));
  }
  return requestGitlabAsset(connection, url, signal);
};

const requestGitlabAsset = async (
  connection: GitLabConnection,
  url: string,
  signal?: AbortSignal,
): Promise<Blob> => {
  const response = await fetch(url, {
    headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
      'PRIVATE-TOKEN': connection.gitToken,
    }),
    // An avatar redirect may point to a third-party CDN. The avatar component
    // retries it as a regular image without sending the account's request headers.
    redirect: 'error',
    signal,
  });

  if (!response.ok) {
    throw new GitLabResponseError('gitlab.gitlabAssetError', response.status);
  }

  return response.blob();
};

export const resolveGitlabRequestUrl = (
  gitlabUrl: string,
  path: string,
): string => {
  const baseUrl = normalizeGitlabBaseUrl(gitlabUrl);
  if (!shouldUseGitlabProxy()) {
    return `${baseUrl}${path}`;
  }

  const { host, pathname } = new URL(baseUrl);
  return `${GIT_PROXY_PREFIX}/${host}${pathname.replace(/\/+$/, '')}${path}`;
};

export const buildGitlabRequestHeaders = (
  gitlabUrl: string,
  headers: Record<string, string>,
): Record<string, string> => {
  if (!shouldUseGitlabProxy()) {
    return headers;
  }

  const { protocol } = getGitlabOrigin(gitlabUrl);

  return {
    ...headers,
    'X-Gitlab-Proxy-Protocol': protocol,
  };
};

const getRetryAfterMs = (response: Response): number | null => {
  const retryAfter = response.headers.get('retry-after')?.trim();
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.ceil(seconds * 1000);
    }

    const retryAt = Date.parse(retryAfter);
    if (Number.isFinite(retryAt)) {
      return Math.max(0, retryAt - Date.now());
    }
  }

  const resetAt = Number(response.headers.get('ratelimit-reset'));
  if (Number.isFinite(resetAt) && resetAt > 0) {
    return Math.max(0, resetAt * 1000 - Date.now());
  }

  return null;
};

export class GitLabApiError extends LocalizedError {
  constructor(
    readonly status: number,
    readonly retryAfterMs: number | null = null,
    detail?: string,
  ) {
    super('gitlab.apiError', { status }, detail);
    this.name = 'GitLabApiError';
  }
}

export const gitlabGraphql = async <T>(
  connection: GitLabConnection,
  query: string,
  variables?: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> => {
  if (isAndroidInBackground() && /^\s*query\b/.test(query))
    await waitForForeground(signal);
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, '/api/graphql'),
    {
      method: 'POST',
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({ query, variables }),
      signal,
    },
  );

  if (!response.ok) {
    if (response.status === 400) {
      const payload = (await response
        .json()
        .catch(() => null)) as GraphQLResponse<T> | null;
      if (Array.isArray(payload?.errors) && payload.errors.length) {
        throw new GitLabGraphqlError(payload.errors);
      }
    }
    throw new GitLabResponseError('gitlab.gitlabGraphqlError', response.status);
  }

  const payload = (await response.json()) as GraphQLResponse<T>;

  if (payload.errors?.length) {
    throw new GitLabGraphqlError(payload.errors);
  }

  if (!payload.data) {
    throw new LocalizedError('gitlab.gitlabGraphqlReturnedAnEmptyResponse');
  }

  return payload.data;
};

export type GitlabRestQuery = Record<
  string,
  string | number | boolean | readonly (string | number)[] | null | undefined
>;

export const buildGitlabPath = (path: string, query?: GitlabRestQuery) => {
  if (!query) {
    return path;
  }

  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, String(item));
    } else if (value != null) {
      params.set(key, String(value));
    }
  }

  const queryString = params.toString();
  if (!queryString) {
    return path;
  }

  return `${path}${path.includes('?') ? '&' : '?'}${queryString}`;
};

export const gitlabFetch = async (
  connection: GitLabConnection,
  path: string,
  signal?: AbortSignal,
  options?: Pick<RequestInit, 'cache' | 'method' | 'body' | 'redirect'>,
) => {
  if (
    isAndroidInBackground() &&
    (!options?.method || options.method === 'GET' || options.method === 'HEAD')
  )
    await waitForForeground(signal);
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${path}`),
    {
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
      }),
      ...options,
      signal,
    },
  );

  if (!response.ok) {
    throw new GitLabApiError(
      response.status,
      response.status === 429 ? getRetryAfterMs(response) : null,
    );
  }

  return response;
};

export const gitlabPostForm = async <T>(
  connection: GitLabConnection,
  path: string,
  formData: FormData,
  signal?: AbortSignal,
): Promise<T> => {
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${path}`),
    {
      method: 'POST',
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
      }),
      body: formData,
      signal,
    },
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new GitLabApiError(
      response.status,
      response.status === 429 ? getRetryAfterMs(response) : null,
      errorBody,
    );
  }

  return (await response.json()) as T;
};

const sendGitlabJson = async (
  method: 'POST' | 'PUT' | 'PATCH',
  connection: GitLabConnection,
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<Response> => {
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${path}`),
    {
      method,
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify(body),
      signal,
    },
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new GitLabApiError(
      response.status,
      response.status === 429 ? getRetryAfterMs(response) : null,
      errorBody,
    );
  }

  return response;
};

const writeGitlabJson =
  (method: 'POST' | 'PUT' | 'PATCH') =>
  async <T>(
    connection: GitLabConnection,
    path: string,
    body: unknown,
    signal?: AbortSignal,
  ): Promise<T> => {
    const response = await sendGitlabJson(
      method,
      connection,
      path,
      body,
      signal,
    );
    return (await response.json()) as T;
  };

export const gitlabPostNoContent = async (
  connection: GitLabConnection,
  path: string,
  body: unknown,
  signal?: AbortSignal,
) => {
  await sendGitlabJson('POST', connection, path, body, signal);
};

export const gitlabPost = writeGitlabJson('POST');
export const gitlabPut = writeGitlabJson('PUT');
export const gitlabPatch = writeGitlabJson('PATCH');

export const gitlabDelete = async (
  connection: GitLabConnection,
  path: string,
  signal?: AbortSignal,
): Promise<void> => {
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${path}`),
    {
      method: 'DELETE',
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
      }),
      signal,
    },
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new LocalizedError(
      'gitlab.apiError',
      { status: response.status },
      errorBody,
    );
  }
};

export const fetchGitlabJson = async <T>(
  connection: GitLabConnection,
  path: string,
  options?: {
    query?: Record<string, string | number | boolean | null | undefined>;
    signal?: AbortSignal;
    cache?: RequestCache;
  },
): Promise<T> => {
  const response = await gitlabFetch(
    connection,
    buildGitlabPath(path, options?.query),
    options?.signal,
    options?.cache ? { cache: options.cache } : undefined,
  );

  return (await response.json()) as T;
};

export const gitlabWebFetch = async (
  connection: GitLabConnection,
  path: string,
  signal?: AbortSignal,
  options?: Pick<RequestInit, 'cache'>,
) => {
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, path),
    {
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      }),
      redirect: 'manual',
      ...options,
      signal,
    },
  );

  if (
    response.type === 'opaqueredirect' ||
    (response.status >= 300 && response.status < 400)
  ) {
    throw new LocalizedError('gitlab.gitlabWebApiRequiresSignInCheck');
  }

  if (!response.ok) {
    throw new GitLabResponseError('gitlab.gitlabWebApiError', response.status);
  }

  return response;
};

export const buildMergeRequestWebPath = (
  projectPath: string,
  mergeRequestIid: number,
  resource: string,
) => `/${projectPath}/-/merge_requests/${mergeRequestIid}/${resource}`;

export const fetchGitlabWebResponse = async (
  connection: GitLabConnection,
  path: string,
  options?: {
    query?: Record<string, string | number | boolean | null | undefined>;
    signal?: AbortSignal;
    method?: 'POST';
  },
): Promise<Response> => {
  const response = await fetch(
    resolveGitlabRequestUrl(
      connection.gitlabUrl,
      buildGitlabPath(path, options?.query),
    ),
    {
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      }),
      method: options?.method,
      redirect: 'manual',
      signal: options?.signal,
    },
  );

  if (
    response.type === 'opaqueredirect' ||
    (response.status >= 300 && response.status < 400)
  ) {
    throw new LocalizedError('gitlab.gitlabWebApiRequiresSignInCheck');
  }

  if (!response.ok) {
    const errorBody = await response.text();
    throw new GitLabResponseError(
      'gitlab.gitlabWebApiError',
      response.status,
      errorBody.slice(0, 200),
    );
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    const body = await response.text();
    throw new LocalizedError(
      'gitlab.webApiInvalidResponse',
      { status: response.status },
      body.slice(0, 200),
    );
  }

  return response;
};

export const fetchGitlabWebJson = async <T>(
  ...args: Parameters<typeof fetchGitlabWebResponse>
): Promise<T> => (await fetchGitlabWebResponse(...args)).json();
