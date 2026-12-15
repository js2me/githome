import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {gitlabFetch} from '../../client';
import type {Read} from './read';

export async function fetchNotificationData<T>(
  connection: GitLabConnection, reader: Read<T>, signal: AbortSignal,
) {
  let step = reader.next();
  while (!step.done) {
    signal.throwIfAborted();
    const response = await gitlabFetch(connection, step.value,
      AbortSignal.any([signal, AbortSignal.timeout(20_000)]), {cache:'no-store'});
    const next = response.headers.get('x-next-page');
    const link = response.headers.get('link');
    const data: unknown = await response.json();
    signal.throwIfAborted();
    step = reader.next({
      data, time: Date.parse(response.headers.get('date') ?? '') || undefined,
      next: next !== null ? !!next : link ? /rel="next"/i.test(link) : undefined,
    });
  }
  return step.value;
}
