import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { CLOUD_API, CLOUD_PROXY_PREFIX } from './cloud-origins';

export class CloudRequestError extends LocalizedError {
  constructor(readonly status: number) {
    super('connection.requestFailedHttp', { v1: status });
  }
}

export const createCloudClient = (
  provider: keyof typeof CLOUD_API,
  headers: Record<string, string>,
) => {
  const { origin, prefix } = CLOUD_API[provider];

  const validateUrl = (input: string) => {
    const url = new URL(input, origin);
    if (
      url.origin !== origin ||
      !url.pathname.startsWith(prefix) ||
      url.username ||
      url.password
    ) {
      throw new Error('Invalid provider API URL');
    }
    return url;
  };

  const request = async <T>(
    input: string,
    signal: AbortSignal,
    body?: object,
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' = body ? 'POST' : 'GET',
    format: 'json' | 'text' = 'json',
    accept = format === 'text' ? 'text/plain' : 'application/json',
  ): Promise<{ data: T; headers: Headers }> => {
    const url = validateUrl(input);
    const path = url.pathname + url.search;
    const proxied =
      import.meta.env.DEV || import.meta.env.VITE_ELECTRON === true;
    const jobLog =
      provider === 'github' &&
      method === 'GET' &&
      format === 'text' &&
      /^\/repos\/[\w.-]+\/[\w.-]+\/actions\/jobs\/[1-9]\d*\/logs$/.test(
        url.pathname,
      );
    const response = await fetch(
      proxied ? `${CLOUD_PROXY_PREFIX}/${provider}${path}` : url.href,
      {
        method,
        headers: {
          ...headers,
          Accept: accept,
          ...(body && { 'Content-Type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
        cache: 'no-store',
        redirect: jobLog && !proxied ? 'follow' : 'error',
        signal,
      },
    );
    if (!response.ok) {
      throw new CloudRequestError(response.status);
    }
    const data =
      response.status === 204
        ? undefined
        : format === 'text'
          ? jobLog
            ? await readLog(response)
            : await response.text()
          : await response.json();
    return { data: data as T, headers: response.headers };
  };

  return request;
};

export type CloudRequest = ReturnType<typeof createCloudClient>;

async function readLog(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  const limit = 2 * 1024 * 1024;
  try {
    while (bytes < limit) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      const chunk = value.subarray(0, limit - bytes);
      bytes += chunk.length;
      text += decoder.decode(chunk, { stream: true });
    }
    return `${text}${decoder.decode()}\n…`;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
