import {
  fetchGitlabJson,
  GitLabApiError,
  gitlabDelete,
  gitlabPost,
  gitlabPut,
} from '@/shared/api/gitlab/client';
import { fetchPaginatedItems } from '@/shared/api/gitlab/fetch-paginated-items';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export interface ScheduleFields {
  description: string;
  ref: string;
  cron: string;
  cron_timezone: string;
  active: boolean;
}
export interface Schedule extends ScheduleFields {
  id: number;
  next_run_at?: string | null;
  owner?: { id?: number; username: string } | null;
  updated_at?: string;
  inputs?: { name: string; value: unknown }[];
}
export type ScheduleChange =
  | { kind: 'save'; id?: number; fields: ScheduleFields }
  | { kind: 'play' | 'delete' | 'take_ownership'; id: number };

const fields = [
  'description',
  'ref',
  'cron',
  'cron_timezone',
  'active',
] as const;

function changedFields(original: Schedule, edited: ScheduleFields) {
  return Object.fromEntries(
    fields
      .filter((field) => edited[field] !== original[field])
      .map((field) => [field, edited[field]]),
  );
}

export class SchedulesApi {
  private readonly path: string;
  constructor(
    private readonly connection: GitLabConnection,
    projectId: number,
    private readonly signal: AbortSignal,
  ) {
    this.path = `/projects/${projectId}/pipeline_schedules`;
  }

  list() {
    return fetchPaginatedItems<Schedule>(
      this.connection,
      this.path,
      {},
      this.signal,
      undefined,
      'no-store',
    );
  }
  async change(
    change: ScheduleChange,
    original: Schedule | undefined,
    allowed: () => boolean,
  ) {
    const { connection, path, signal } = this;
    signal.throwIfAborted();
    if (!allowed()) throw new LocalizedError('schedule.forbidden');
    if (change.kind === 'save' && change.id === undefined) {
      if (original) throw new LocalizedError('schedule.changed');
      await gitlabPost(connection, path, change.fields, signal);
      return;
    }
    if (!change.id || !Number.isSafeInteger(change.id) || change.id < 1)
      throw new RangeError('pipeline_schedule_id');
    const target = `${path}/${change.id}`;
    if (!original || original.id !== change.id)
      throw new LocalizedError('schedule.changed');
    // There is no revision parameter for play, take_ownership or delete.
    // Compare the schedule the user saw with an uncached read before writing.
    const current = await fetchGitlabJson<Schedule>(connection, target, {
      signal,
      cache: 'no-store',
    }).catch((error) => {
      if (error instanceof GitLabApiError && error.status === 404)
        throw new LocalizedError('schedule.changed');
      throw error;
    });
    if (
      current?.id !== original.id ||
      current.updated_at !== original.updated_at ||
      current.owner?.id !== original.owner?.id ||
      current.owner?.username !== original.owner?.username ||
      fields.some((field) => current[field] !== original[field]) ||
      JSON.stringify(current.inputs) !== JSON.stringify(original.inputs)
    )
      throw new LocalizedError('schedule.changed');
    signal.throwIfAborted();
    if (!allowed()) throw new LocalizedError('schedule.forbidden');
    switch (change.kind) {
      case 'save': {
        const patch = changedFields(original, change.fields);
        if (Object.keys(patch).length)
          await gitlabPut(connection, target, patch, signal);
        break;
      }
      case 'delete':
        await gitlabDelete(connection, target, signal);
        break;
      default:
        await gitlabPost(connection, `${target}/${change.kind}`, {}, signal);
    }
  }
}
