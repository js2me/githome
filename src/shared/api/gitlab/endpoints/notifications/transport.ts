import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { GitLabApiError, gitlabFetch } from '../../client';
import type { GitLabPage, Read } from './read';

async function page(
  connection: GitLabConnection,
  path: string,
  signal: AbortSignal,
): Promise<GitLabPage> {
  const deadline = new AbortController();
  const timeout = setTimeout(() => deadline.abort(), 20_000);
  const clear = () => clearTimeout(timeout);
  signal.addEventListener('abort', clear, { once: true });
  try {
    const response = await gitlabFetch(
      connection,
      path,
      AbortSignal.any([signal, deadline.signal]),
      { cache: 'no-store' },
    );
    const next = response.headers.get('x-next-page');
    const link = response.headers.get('link');
    return {
      data: await response.json(),
      time: Date.parse(response.headers.get('date') ?? '') || undefined,
      next:
        next !== null ? !!next : link ? /rel="next"/i.test(link) : undefined,
    };
  } catch (error) {
    // A deleted run/MR must not block the next check for the entire project.
    if (
      error instanceof GitLabApiError &&
      error.status === 404 &&
      /\/(pipelines|merge_requests)\//.test(path)
    )
      return { data: null, missing: true };
    throw error;
  } finally {
    signal.removeEventListener('abort', clear);
    clear();
  }
}

export async function fetchNotificationData<T>(
  connection: GitLabConnection,
  reader: Read<T>,
  signal: AbortSignal,
) {
  let step = reader.next();
  while (!step.done) {
    signal.throwIfAborted();
    const result = await page(connection, step.value, signal);
    signal.throwIfAborted();
    step = reader.next(result);
  }
  return step.value;
}
